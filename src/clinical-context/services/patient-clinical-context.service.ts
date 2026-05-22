import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { FeatureFlagService } from '../../common/services/feature-flag.service';
import { Consultation } from '../../consultation/consultation.entity';
import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import {
  FollowUpType,
  HospitalizationFollowUp,
} from '../../hospitalization/hospitalization-followup.entity';
import { Patient } from '../../patient/patient.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import {
  getDepartmentScopeCacheKey,
  getAccessibleDepartmentIds,
} from '../../staff/utils/department-access.util';
import { PatientClinicalContextDto } from '../dto/patient-clinical-context.dto';
import {
  ClinicalFactCategory,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';
import {
  getClinicalContextCapabilities,
  isClinicalContextAlertsEnabled,
  isClinicalContextCacheEnabled,
  isClinicalContextReadEnabled,
} from '../feature-flags/clinical-context-feature-flags';
import {
  LatestVitalsSummary,
  LegacyVitalsCandidate,
} from '../interfaces/clinical-context.interfaces';
import {
  PatientClinicalContextProjection,
  PatientClinicalFactProjection,
} from '../projections/patient-clinical-context.projection';
import { ClinicalContextCacheRepository } from '../repositories/clinical-context-cache.repository';
import { ClinicalAlertService } from './clinical-alert.service';
import { ClinicalObservationService } from './clinical-observation.service';
import { ClinicalTerminologyService } from './clinical-terminology.service';
import { PatientClinicalFactService } from './patient-clinical-fact.service';
import { AllergyProjectionService } from '../projections/allergy-projection.service';
import { VitalsProjectionService } from '../projections/vitals-projection.service';
import { ProblemProjectionService } from '../projections/problem-projection.service';
import { AlertProjectionService } from '../projections/alert-projection.service';
import { TriageProjectionService } from '../projections/triage-projection.service';

@Injectable()
export class PatientClinicalContextService {
  private readonly logger = new Logger(PatientClinicalContextService.name);

  constructor(
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    @InjectRepository(Consultation)
    private readonly consultationRepository: Repository<Consultation>,
    @InjectRepository(HospitalizationFollowUp)
    private readonly followUpRepository: Repository<HospitalizationFollowUp>,
    private readonly featureFlags: FeatureFlagService,
    private readonly cacheRepository: ClinicalContextCacheRepository,
    private readonly factService: PatientClinicalFactService,
    private readonly observationService: ClinicalObservationService,
    private readonly terminologyService: ClinicalTerminologyService,
    private readonly alertService: ClinicalAlertService,
    private readonly allergyProjection: AllergyProjectionService,
    private readonly vitalsProjection: VitalsProjectionService,
    private readonly problemProjection: ProblemProjectionService,
    private readonly alertProjection: AlertProjectionService,
    private readonly triageProjection: TriageProjectionService,
  ) {}

  async getPatientClinicalContext(
    patientId: number,
    tenantId: number,
    membership: StaffMembership,
  ): Promise<PatientClinicalContextDto> {
    const capabilities = getClinicalContextCapabilities(this.featureFlags);
    const scopeKey = getDepartmentScopeCacheKey(membership);

    if (
      capabilities.cacheEnabled &&
      isClinicalContextCacheEnabled(this.featureFlags)
    ) {
      const cached =
        await this.cacheRepository.getPatientContext<PatientClinicalContextDto>(
          tenantId,
          patientId,
          scopeKey,
        );
      if (cached) {
        return plainToInstance(PatientClinicalContextDto, cached);
      }
    }

    const patient = await this.patientRepository.findOne({
      where: {
        id: patientId,
        user: { id: tenantId },
      },
      relations: ['user'],
    });

    if (!patient) {
      throw new NotFoundException(`Patient ${patientId} introuvable`);
    }

    const structuredReadsEnabled = isClinicalContextReadEnabled(
      this.featureFlags,
    );

    const [
      structuredFacts,
      latestStructuredVitals,
      recentTriage,
      recentObservations,
      legacyLatestVitals,
    ] = await Promise.all([
      structuredReadsEnabled
        ? this.factService.findActiveFacts(patientId, tenantId, membership)
        : Promise.resolve([]),
      structuredReadsEnabled
        ? this.observationService.findLatestVitals(
            patientId,
            tenantId,
            membership,
          )
        : Promise.resolve(null),
      structuredReadsEnabled
        ? this.observationService.findRecentTriage(
            patientId,
            tenantId,
            membership,
          )
        : Promise.resolve(null),
      structuredReadsEnabled
        ? this.observationService.findRecentObservations(
            patientId,
            tenantId,
            12,
            membership,
          )
        : Promise.resolve([]),
      this.findLegacyLatestVitals(patientId, tenantId, membership),
    ]);

    if (structuredFacts.length === 0 && capabilities.engineEnabled) {
      this.factService.scheduleBackfillFromPatientMaster(patient, membership);
    }

    const derivedFacts = this.factService.buildDerivedFactsFromPatient(patient);
    const activeFacts = this.mergeFacts(structuredFacts, derivedFacts);
    const allergies = this.buildAllergyList(patient, activeFacts);
    const problemList = capabilities.problemListEnabled
      ? activeFacts.filter(
          (fact) => fact.category !== ClinicalFactCategory.ALLERGY,
        )
      : [];

    const latestVitals = this.pickLatestVitals(
      latestStructuredVitals,
      legacyLatestVitals,
    );

    const effectiveRecentObservations =
      recentObservations.length > 0 || !legacyLatestVitals
        ? recentObservations
        : [
            {
              observationType: ObservationType.VITAL_SIGNS,
              sourceType: legacyLatestVitals.sourceType,
              sourceId: legacyLatestVitals.sourceId,
              recordedAt: legacyLatestVitals.recordedAt,
              validationStatus:
                legacyLatestVitals.validationStatus ??
                ObservationValidationStatus.VALIDATED,
              summary: legacyLatestVitals.summary,
              payload: legacyLatestVitals.vitals as Record<string, any>,
            },
          ];

    const alerts =
      capabilities.alertsEnabled &&
      isClinicalContextAlertsEnabled(this.featureFlags)
        ? this.alertService.buildAlerts({
            activeFacts,
            latestVitals: latestVitals?.vitals ?? null,
            latestVitalsSourceType: latestVitals?.sourceType ?? null,
            latestVitalsSourceId: latestVitals?.sourceId ?? null,
          })
        : [];

    const patientSummary = {
      fullName: `${patient.firstName} ${patient.lastName}`.trim(),
      age: this.calculateAge(patient.dateOfBirth),
      bloodType: patient.bloodType ?? null,
      allergiesCount: allergies.length,
      problemCount: problemList.length,
      bmi: latestVitals?.vitals.imc ?? this.computeBmi(latestVitals?.vitals),
    };

    const sources = {
      usedStructuredFacts: structuredFacts.length > 0,
      usedStructuredObservations: recentObservations.length > 0,
      usedLegacyFallback: Boolean(
        legacyLatestVitals &&
        (!latestStructuredVitals ||
          legacyLatestVitals.recordedAt > latestStructuredVitals.recordedAt),
      ),
      latestVitalsSourceType: latestVitals?.sourceType ?? null,
      latestVitalsSourceId: latestVitals?.sourceId ?? null,
    };

    const projection: PatientClinicalContextProjection = {
      patientId,
      tenantId,
      generatedAt: new Date(),
      contextVersion: '',
      contextSummary: '',
      patientSummary,
      allergies,
      problemList,
      activeFacts,
      latestVitals,
      recentTriage,
      recentObservations: effectiveRecentObservations,
      alerts,
      capabilities,
      sources,
    };

    projection.contextSummary = this.buildContextSummary(projection);
    projection.contextVersion = this.computeContextVersion(patient, projection);

    const dto = plainToInstance(PatientClinicalContextDto, projection, {
      excludeExtraneousValues: false,
    });

    if (capabilities.cacheEnabled) {
      await this.cacheRepository.setPatientContext(
        tenantId,
        patientId,
        scopeKey,
        dto,
        60 * 1000,
      );
    }

    return dto;
  }

  private async findLegacyLatestVitals(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<LegacyVitalsCandidate | null> {
    const [latestConsultation, latestFollowUp] = await Promise.all([
      this.findLatestConsultationVitals(patientId, tenantId, membership),
      this.findLatestFollowUpVitals(patientId, tenantId, membership),
    ]);

    if (!latestConsultation) {
      return latestFollowUp;
    }

    if (!latestFollowUp) {
      return latestConsultation;
    }

    return latestConsultation.recordedAt >= latestFollowUp.recordedAt
      ? latestConsultation
      : latestFollowUp;
  }

  private async findLatestConsultationVitals(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<LegacyVitalsCandidate | null> {
    const query = this.consultationRepository
      .createQueryBuilder('consultation')
      .where('consultation.patientId = :patientId', { patientId })
      .andWhere('consultation.userId = :tenantId', { tenantId })
      .andWhere('consultation.signesVitaux IS NOT NULL')
      .orderBy('consultation.updatedAt', 'DESC')
      .addOrderBy('consultation.id', 'DESC');

    const accessibleDepartments = getAccessibleDepartmentIds(membership);
    if (accessibleDepartments !== null) {
      if (accessibleDepartments.length === 0) {
        return null;
      }
      query.andWhere(
        '(consultation.departmentId IS NULL OR consultation.departmentId IN (:...departmentIds))',
        {
          departmentIds: accessibleDepartments,
        },
      );
    }

    const consultation = await query.getOne();
    if (!consultation?.signesVitaux) {
      return null;
    }

    const vitals = consultation.signesVitaux as SignesVitauxDto;
    return {
      recordedAt: consultation.updatedAt ?? consultation.createdAt,
      sourceType: 'CONSULTATION',
      sourceId: String(consultation.id),
      vitals,
      summary: this.formatLegacyVitalsSummary(vitals),
      authorMembershipId:
        consultation.createdByMembershipId ??
        consultation.medecinMembershipId ??
        null,
      validationStatus: ObservationValidationStatus.VALIDATED,
    };
  }

  private async findLatestFollowUpVitals(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<LegacyVitalsCandidate | null> {
    const query = this.followUpRepository
      .createQueryBuilder('followup')
      .innerJoinAndSelect('followup.hospitalization', 'hospitalization')
      .where('hospitalization.patientId = :patientId', { patientId })
      .andWhere('hospitalization.userId = :tenantId', { tenantId })
      .andWhere(
        `(
          followup.temperature IS NOT NULL OR
          followup.bloodPressure IS NOT NULL OR
          followup.heartRate IS NOT NULL OR
          followup.respiratoryRate IS NOT NULL OR
          followup.oxygenSaturation IS NOT NULL OR
          followup.glucoseLevel IS NOT NULL OR
          followup.painLevel IS NOT NULL
        )`,
      )
      .orderBy('followup.dateTime', 'DESC')
      .addOrderBy('followup.id', 'DESC');

    const accessibleDepartments = getAccessibleDepartmentIds(membership);
    if (accessibleDepartments !== null) {
      if (accessibleDepartments.length === 0) {
        return null;
      }
      query.andWhere('hospitalization.departmentId IN (:...departmentIds)', {
        departmentIds: accessibleDepartments,
      });
    }

    const followUp = await query.getOne();
    if (!followUp) {
      return null;
    }

    const vitals = this.mapFollowUpToVitals(followUp);
    if (!this.hasAnyVitals(vitals)) {
      return null;
    }

    return {
      recordedAt: followUp.dateTime ?? followUp.updatedAt ?? followUp.createdAt,
      sourceType: 'HOSPITALIZATION_FOLLOWUP',
      sourceId: String(followUp.id),
      vitals,
      summary: this.formatLegacyVitalsSummary(vitals),
      authorMembershipId:
        followUp.createdByMembershipId ?? followUp.staffMembershipId ?? null,
      validationStatus: ObservationValidationStatus.VALIDATED,
    };
  }

  private mapFollowUpToVitals(
    followUp: HospitalizationFollowUp,
  ): SignesVitauxDto {
    const bloodPressure = this.parseBloodPressure(followUp.bloodPressure);

    return {
      tensionArterielle:
        bloodPressure.systolique !== undefined ||
        bloodPressure.diastolique !== undefined
          ? {
              systolique: bloodPressure.systolique,
              diastolique: bloodPressure.diastolique,
            }
          : undefined,
      temperature:
        typeof followUp.temperature === 'number'
          ? { valeur: followUp.temperature }
          : undefined,
      frequenceCardiaque:
        typeof followUp.heartRate === 'number'
          ? { valeur: followUp.heartRate }
          : undefined,
      frequenceRespiratoire:
        typeof followUp.respiratoryRate === 'number'
          ? { valeur: followUp.respiratoryRate }
          : undefined,
      saturationOxygene:
        typeof followUp.oxygenSaturation === 'number'
          ? { valeur: followUp.oxygenSaturation }
          : undefined,
      glycemie:
        typeof followUp.glucoseLevel === 'number'
          ? { valeur: followUp.glucoseLevel }
          : undefined,
      douleur:
        typeof followUp.painLevel === 'string'
          ? {
              score: this.parsePainScore(followUp.painLevel),
              localisation: followUp.painLevel,
            }
          : undefined,
    };
  }

  private parseBloodPressure(value?: string | null): {
    systolique?: number;
    diastolique?: number;
  } {
    if (!value) {
      return {};
    }

    const match = value.match(/(\d{2,3})\s*[\/-]\s*(\d{2,3})/);
    if (!match) {
      return {};
    }

    return {
      systolique: Number(match[1]),
      diastolique: Number(match[2]),
    };
  }

  private parsePainScore(value?: string | null): number | undefined {
    if (!value) {
      return undefined;
    }

    const match = value.match(/\d{1,2}/);
    if (!match) {
      return undefined;
    }

    return Number(match[0]);
  }

  private hasAnyVitals(vitals: SignesVitauxDto | null | undefined): boolean {
    if (!vitals) {
      return false;
    }

    return Boolean(
      vitals.tensionArterielle?.systolique !== undefined ||
      vitals.tensionArterielle?.diastolique !== undefined ||
      vitals.temperature?.valeur !== undefined ||
      vitals.saturationOxygene?.valeur !== undefined ||
      vitals.frequenceCardiaque?.valeur !== undefined ||
      vitals.frequenceRespiratoire?.valeur !== undefined ||
      vitals.glycemie?.valeur !== undefined ||
      vitals.douleur?.score !== undefined,
    );
  }

  private buildAllergyList(
    patient: Patient,
    activeFacts: PatientClinicalFactProjection[],
  ): string[] {
    const factAllergies = activeFacts
      .filter((fact) => fact.category === ClinicalFactCategory.ALLERGY)
      .map((fact) => fact.label);

    const legacyAllergies = this.terminologyService.splitClinicalText(
      patient.allergies,
    );

    // Use projection service to build deduped allergy list
    return this.allergyProjection.buildAllergies(
      factAllergies,
      legacyAllergies,
    );
  }

  private mergeFacts(
    structuredFacts: Array<{
      id: number;
      category: ClinicalFactCategory;
      subcategory?: string | null;
      label: string;
      normalizedKey: string;
      status: any;
      permanence: any;
      severity?: string | null;
      criticality: any;
      onsetDate?: Date | null;
      resolvedAt?: Date | null;
      sourceType: string;
      sourceId: string;
      metadata?: Record<string, any> | null;
      createdAt: Date;
      reviewedAt?: Date | null;
    }>,
    derivedFacts: PatientClinicalFactProjection[],
  ): PatientClinicalFactProjection[] {
    const merged = new Map<string, PatientClinicalFactProjection>();

    for (const fact of structuredFacts) {
      const key = `${fact.category}:${fact.normalizedKey}`;
      merged.set(key, {
        id: fact.id,
        category: fact.category,
        subcategory: fact.subcategory,
        label: fact.label,
        normalizedKey: fact.normalizedKey,
        status: fact.status,
        permanence: fact.permanence,
        severity: fact.severity,
        criticality: fact.criticality,
        onsetDate: fact.onsetDate,
        resolvedAt: fact.resolvedAt,
        sourceType: fact.sourceType,
        sourceId: fact.sourceId,
        metadata: fact.metadata,
        createdAt: fact.createdAt,
        reviewedAt: fact.reviewedAt,
        isStructured: true,
      });
    }

    for (const fact of derivedFacts) {
      const key = `${fact.category}:${fact.normalizedKey}`;
      if (!merged.has(key)) {
        merged.set(key, fact);
      }
    }

    return Array.from(merged.values()).sort((left, right) => {
      const leftDate = left.createdAt ? new Date(left.createdAt).getTime() : 0;
      const rightDate = right.createdAt
        ? new Date(right.createdAt).getTime()
        : 0;
      return rightDate - leftDate;
    });
  }

  private pickLatestVitals(
    structured: LatestVitalsSummary | null,
    legacy: LegacyVitalsCandidate | null,
  ): {
    vitals: SignesVitauxDto;
    recordedAt: Date;
    sourceType: string;
    sourceId: string;
    validationStatus?: ObservationValidationStatus | null;
    summary: string;
  } | null {
    if (!structured && !legacy) {
      return null;
    }

    if (!structured) {
      return legacy
        ? {
            vitals: legacy.vitals,
            recordedAt: legacy.recordedAt,
            sourceType: legacy.sourceType,
            sourceId: legacy.sourceId,
            validationStatus: legacy.validationStatus,
            summary: legacy.summary,
          }
        : null;
    }

    if (!legacy || structured.recordedAt >= legacy.recordedAt) {
      return {
        vitals: structured.vitals,
        recordedAt: structured.recordedAt,
        sourceType: structured.sourceType,
        sourceId: structured.sourceId,
        validationStatus: structured.validationStatus,
        summary: structured.summary,
      };
    }

    return {
      vitals: legacy.vitals,
      recordedAt: legacy.recordedAt,
      sourceType: legacy.sourceType,
      sourceId: legacy.sourceId,
      validationStatus: legacy.validationStatus,
      summary: legacy.summary,
    };
  }

  private buildContextSummary(
    projection: PatientClinicalContextProjection,
  ): string {
    const parts: string[] = [];

    if (projection.patientSummary.bloodType) {
      parts.push(`GS ${projection.patientSummary.bloodType}`);
    }

    if (projection.allergies.length > 0) {
      parts.push(`Allergies: ${projection.allergies.slice(0, 2).join(', ')}`);
    }

    if (projection.problemList.length > 0) {
      parts.push(
        `Problèmes: ${projection.problemList
          .slice(0, 2)
          .map((item) => item.label)
          .join(', ')}`,
      );
    }

    if (projection.latestVitals?.summary) {
      parts.push(projection.latestVitals.summary);
    }

    return parts.join(' • ') || 'Contexte clinique minimal disponible';
  }

  private computeContextVersion(
    patient: Patient,
    projection: PatientClinicalContextProjection,
  ): string {
    const seed = {
      patientUpdatedAt: patient.updatedAt?.toISOString() ?? null,
      factKeys: projection.activeFacts.map((fact) => [
        fact.category,
        fact.normalizedKey,
        fact.status,
        fact.sourceType,
      ]),
      latestVitalsAt:
        projection.latestVitals?.recordedAt?.toISOString() ?? null,
      recentObservationIds: projection.recentObservations
        .slice(0, 10)
        .map(
          (item) =>
            `${item.sourceType}:${item.sourceId}:${item.recordedAt.toISOString()}`,
        ),
      triageAt: projection.recentTriage?.recordedAt?.toISOString() ?? null,
    };

    return createHash('sha256')
      .update(JSON.stringify(seed))
      .digest('hex')
      .slice(0, 32);
  }

  private calculateAge(dateOfBirth?: Date | null): number | null {
    if (!dateOfBirth) {
      return null;
    }

    const birthDate = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDelta = today.getMonth() - birthDate.getMonth();

    if (
      monthDelta < 0 ||
      (monthDelta === 0 && today.getDate() < birthDate.getDate())
    ) {
      age -= 1;
    }

    return age;
  }

  private computeBmi(vitals?: SignesVitauxDto | null): number | null {
    if (!vitals?.poids || !vitals.taille) {
      return null;
    }

    if (vitals.imc) {
      return vitals.imc;
    }

    const heightInMeters =
      vitals.taille > 10 ? vitals.taille / 100 : vitals.taille;
    if (!heightInMeters) {
      return null;
    }

    const bmi = vitals.poids / (heightInMeters * heightInMeters);
    return Number.isFinite(bmi) ? Number(bmi.toFixed(1)) : null;
  }

  private formatLegacyVitalsSummary(vitals: SignesVitauxDto): string {
    const parts: string[] = [];

    if (
      typeof vitals.tensionArterielle?.systolique === 'number' &&
      typeof vitals.tensionArterielle?.diastolique === 'number'
    ) {
      parts.push(
        `TA ${vitals.tensionArterielle.systolique}/${vitals.tensionArterielle.diastolique}`,
      );
    }

    if (typeof vitals.temperature?.valeur === 'number') {
      parts.push(`T° ${vitals.temperature.valeur}°C`);
    }

    if (typeof vitals.saturationOxygene?.valeur === 'number') {
      parts.push(`SpO₂ ${vitals.saturationOxygene.valeur}%`);
    }

    if (typeof vitals.frequenceCardiaque?.valeur === 'number') {
      parts.push(`FC ${vitals.frequenceCardiaque.valeur}/min`);
    }

    if (typeof vitals.glycemie?.valeur === 'number') {
      parts.push(`Gly ${vitals.glycemie.valeur}`);
    }

    return parts.join(' • ') || 'Signes vitaux legacy';
  }
}
