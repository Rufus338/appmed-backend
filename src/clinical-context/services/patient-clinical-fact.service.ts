import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { AuditService } from '../../audit/audit.service';
import { Patient } from '../../patient/patient.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { ClinicalContextCacheRepository } from '../repositories/clinical-context-cache.repository';
import {
  ClinicalCriticalityLevel,
  ClinicalFactCategory,
  ClinicalFactPermanence,
  ClinicalFactSourceType,
  ClinicalFactStatus,
  ClinicalFactConfidenceLevel,
} from '../enums/clinical-context.enums';
import { PatientClinicalFact } from '../entities/patient-clinical-fact.entity';
import { PatientClinicalFactProjection } from '../projections/patient-clinical-context.projection';
import { ClinicalTerminologyService } from './clinical-terminology.service';
import { randomUUID } from 'crypto';

@Injectable()
export class PatientClinicalFactService {
  private readonly logger = new Logger(PatientClinicalFactService.name);

  constructor(
    @InjectRepository(PatientClinicalFact)
    private readonly factRepository: Repository<PatientClinicalFact>,
    private readonly terminologyService: ClinicalTerminologyService,
    private readonly auditService: AuditService,
    private readonly cacheRepository: ClinicalContextCacheRepository,
  ) {}

  async findActiveFacts(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<PatientClinicalFact[]> {
    const query = this.factRepository
      .createQueryBuilder('fact')
      .where('fact.patientId = :patientId', { patientId })
      .andWhere('fact.tenantId = :tenantId', { tenantId })
      .andWhere('fact.deletedAt IS NULL')
      .andWhere('fact.status IN (:...statuses)', {
        statuses: [
          ClinicalFactStatus.ACTIVE,
          ClinicalFactStatus.PENDING_REVIEW,
        ],
      })
      .orderBy('fact.createdAt', 'DESC');

    const accessibleDepartments = getAccessibleDepartmentIds(membership);
    if (accessibleDepartments !== null) {
      if (accessibleDepartments.length === 0) {
        return [];
      }
      query.andWhere(
        '(fact.departmentId IS NULL OR fact.departmentId IN (:...departmentIds))',
        {
          departmentIds: accessibleDepartments,
        },
      );
    }

    return query.getMany();
  }

  /**
   * Create a new PatientClinicalFact in an append-only fashion.
   * If supersedesFactId is provided, mark the superseded fact as SUPERSEDED and
   * copy its versionGroupId to the new fact (or generate one).
   */
  async createFact(data: Partial<PatientClinicalFact>, membership?: StaffMembership): Promise<PatientClinicalFact> {
    const versionGroupId = data.versionGroupId ?? randomUUID();

    const fact = this.factRepository.create({
      ...data,
      versionGroupId,
    } as any);

    const saved = (await this.factRepository.save(fact)) as unknown as PatientClinicalFact;

    void this.auditService
      .logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT_CLINICAL_FACT,
        resourceId: saved.id,
        membershipId: membership?.id,
        userId: saved.tenantId,
        endpoint: '/system/clinical-context/patient-clinical-fact',
        httpMethod: 'SYSTEM',
        newValues: {
          patientId: saved.patientId,
          category: saved.category,
          normalizedKey: saved.normalizedKey,
        },
        metadata: {
          sourceType: saved.sourceType,
          sourceId: saved.sourceId,
        },
      })
      .catch(() => undefined);

    await this.cacheRepository.bumpVersion(saved.tenantId, saved.patientId);
    return saved;
  }

  /**
   * Supersede an existing fact by creating a new fact that points to it and
   * updating the previous fact status to SUPERSEDED.
   */
  async supersedeFact(
    existingFactId: number,
    newData: Partial<PatientClinicalFact>,
    membership?: StaffMembership,
  ): Promise<PatientClinicalFact> {
    const existing = await this.factRepository.findOne({ where: { id: existingFactId } });
    if (!existing) {
      throw new ForbiddenException('Fact to supersede not found');
    }

    const versionGroupId = existing.versionGroupId ?? randomUUID();

    const newFact = this.factRepository.create({
      ...newData,
      patientId: existing.patientId,
      tenantId: existing.tenantId,
      sourceType: newData.sourceType ?? existing.sourceType,
      sourceId: newData.sourceId ?? existing.sourceId,
      versionGroupId,
      supersedesFactId: existing.id,
    } as any);

    const saved = (await this.factRepository.save(newFact)) as unknown as PatientClinicalFact;

    // Mark existing as SUPERSEDED (append-only semantics)
    existing.status = ClinicalFactStatus.SUPERSEDED;

    await this.factRepository.save(existing);

    void this.auditService
      .logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.PATIENT_CLINICAL_FACT,
        resourceId: saved.id,
        membershipId: membership?.id,
        userId: saved.tenantId,
        endpoint: '/system/clinical-context/patient-clinical-fact/supersede',
        httpMethod: 'SYSTEM',
        metadata: {
          supersedesFactId: existing.id,
          versionGroupId,
        },
      })
      .catch(() => undefined);

    await this.cacheRepository.bumpVersion(saved.tenantId, saved.patientId);
    return saved;
  }

  buildDerivedFactsFromPatient(
    patient: Patient,
  ): PatientClinicalFactProjection[] {
    const facts: PatientClinicalFactProjection[] = [];

    const sources: Array<{
      category: ClinicalFactCategory;
      rawText?: string | null;
      criticality: ClinicalCriticalityLevel;
      permanence: ClinicalFactPermanence;
    }> = [
      {
        category: ClinicalFactCategory.ALLERGY,
        rawText: patient.allergies,
        criticality: ClinicalCriticalityLevel.MODERATE,
        permanence: ClinicalFactPermanence.PERSISTENT,
      },
      {
        category: ClinicalFactCategory.ANTECEDENT_MEDICAL,
        rawText: patient.antecedentsMedicaux,
        criticality: ClinicalCriticalityLevel.LOW,
        permanence: ClinicalFactPermanence.PERSISTENT,
      },
      {
        category: ClinicalFactCategory.ANTECEDENT_SURGICAL,
        rawText: patient.antecedentsChirurgicaux,
        criticality: ClinicalCriticalityLevel.LOW,
        permanence: ClinicalFactPermanence.PERMANENT,
      },
      {
        category: ClinicalFactCategory.ANTECEDENT_FAMILY,
        rawText: patient.antecedentsFamiliaux,
        criticality: ClinicalCriticalityLevel.LOW,
        permanence: ClinicalFactPermanence.PERSISTENT,
      },
    ];

    for (const source of sources) {
      for (const rawItem of this.terminologyService.splitClinicalText(
        source.rawText,
      )) {
        const canonical = this.terminologyService.canonicalizeTerm(rawItem);
        facts.push({
          category: source.category,
          label: canonical.label,
          normalizedKey: canonical.normalizedKey,
          status: ClinicalFactStatus.PENDING_REVIEW,
          permanence: source.permanence,
          criticality: source.criticality,
          sourceType: ClinicalFactSourceType.PATIENT_MASTER,
          sourceId: String(patient.id),
          metadata: {
            legacySource: source.category,
          },
          createdAt: patient.updatedAt ?? patient.createdAt,
          reviewedAt: null,
          isStructured: false,
        });
      }
    }

    const dedupe = new Map<string, PatientClinicalFactProjection>();
    for (const fact of facts) {
      const key = `${fact.category}:${fact.normalizedKey}`;
      if (!dedupe.has(key)) {
        dedupe.set(key, fact);
      }
    }

    return Array.from(dedupe.values());
  }

  scheduleBackfillFromPatientMaster(
    patient: Patient,
    membership?: StaffMembership,
  ): void {
    void this.backfillFromPatientMaster(patient, membership).catch((error) => {
      this.logger.error(
        `Backfill clinical fact échoué pour patient=${patient.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }

  private async backfillFromPatientMaster(
    patient: Patient,
    membership?: StaffMembership,
  ): Promise<void> {
    const projections = this.buildDerivedFactsFromPatient(patient);
    if (projections.length === 0) {
      return;
    }

    let insertedCount = 0;

    for (const projection of projections) {
      const existing = await this.factRepository.findOne({
        where: {
          patientId: patient.id,
          tenantId: patient.user.id,
          normalizedKey: projection.normalizedKey,
          category: projection.category,
          sourceType: ClinicalFactSourceType.PATIENT_MASTER_MIGRATION,
          sourceId: String(patient.id),
        },
      });

      if (existing) {
        continue;
      }

      const saved = await this.createFact(
        {
          patientId: patient.id,
          tenantId: patient.user.id,
          category: projection.category,
          label: projection.label,
          normalizedKey: projection.normalizedKey,
          status: ClinicalFactStatus.PENDING_REVIEW,
          permanence: projection.permanence,
          criticality: projection.criticality,
          sourceType: ClinicalFactSourceType.PATIENT_MASTER_MIGRATION,
          sourceId: String(patient.id),
          createdByMembershipId: membership?.id ?? null,
          confidenceLevel: ClinicalFactConfidenceLevel.LEGACY_IMPORTED,
          metadata: {
            migrationBatchId: `lazy-read-backfill-${patient.id}`,
            legacyCategory: projection.category,
            triggeredByMembershipId: membership?.id ?? null,
          },
        },
        membership,
      );
      insertedCount += 1;

      void this.auditService
        .logAsync({
          action: AuditAction.CREATE,
          resourceType: AuditResourceType.PATIENT_CLINICAL_FACT,
          resourceId: saved.id,
          membershipId: membership?.id,
          userId: patient.user.id,
          endpoint: '/system/clinical-context/backfill',
          httpMethod: 'SYSTEM',
          newValues: {
            patientId: saved.patientId,
            category: saved.category,
            normalizedKey: saved.normalizedKey,
          },
          metadata: {
            sourceType: saved.sourceType,
            sourceId: saved.sourceId,
            origin: 'PATIENT_MASTER_LAZY_BACKFILL',
          },
        })
        .catch(() => undefined);
    }

    if (insertedCount > 0) {
      await this.cacheRepository.bumpVersion(patient.user.id, patient.id);
    }
  }
}
