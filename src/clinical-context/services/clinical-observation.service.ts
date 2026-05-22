import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { AuditService } from '../../audit/audit.service';
import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { ClinicalObservation } from '../entities/clinical-observation.entity';
import {
  ClinicalCriticalityLevel,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';
import {
  LatestVitalsSummary,
  ObservationSummary,
  ShadowObservationInput,
} from '../interfaces/clinical-context.interfaces';

@Injectable()
export class ClinicalObservationService {
  private readonly logger = new Logger(ClinicalObservationService.name);

  constructor(
    @InjectRepository(ClinicalObservation)
    private readonly observationRepository: Repository<ClinicalObservation>,
    private readonly auditService: AuditService,
  ) {}

  async findLatestVitals(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<LatestVitalsSummary | null> {
    const observation = await this.buildScopedQuery(
      patientId,
      tenantId,
      membership,
    )
      .andWhere('observation.observationType = :observationType', {
        observationType: ObservationType.VITAL_SIGNS,
      })
      .orderBy('observation.recordedAt', 'DESC')
      .addOrderBy('observation.id', 'DESC')
      .getOne();

    return observation ? this.toLatestVitalsSummary(observation) : null;
  }

  async findRecentTriage(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ): Promise<ObservationSummary | null> {
    const observation = await this.buildScopedQuery(
      patientId,
      tenantId,
      membership,
    )
      .andWhere('observation.observationType = :observationType', {
        observationType: ObservationType.TRIAGE,
      })
      .orderBy('observation.recordedAt', 'DESC')
      .addOrderBy('observation.id', 'DESC')
      .getOne();

    return observation ? this.toObservationSummary(observation) : null;
  }

  async findRecentObservations(
    patientId: number,
    tenantId: number,
    limit = 10,
    membership?: StaffMembership,
  ): Promise<ObservationSummary[]> {
    const observations = await this.buildScopedQuery(
      patientId,
      tenantId,
      membership,
    )
      .orderBy('observation.recordedAt', 'DESC')
      .addOrderBy('observation.id', 'DESC')
      .limit(limit)
      .getMany();

    return observations.map((observation) =>
      this.toObservationSummary(observation),
    );
  }

  async upsertShadowObservation(
    input: ShadowObservationInput,
  ): Promise<ClinicalObservation | null> {
    const payload = this.sanitizePayload(input.payload);
    if (Object.keys(payload).length === 0) {
      return null;
    }

    const payloadHash = this.stableStringify(payload);
    const existing = await this.observationRepository
      .createQueryBuilder('observation')
      .where('observation.patientId = :patientId', {
        patientId: input.patientId,
      })
      .andWhere('observation.tenantId = :tenantId', {
        tenantId: input.tenantId,
      })
      .andWhere('observation.sourceType = :sourceType', {
        sourceType: input.sourceType,
      })
      .andWhere('observation.sourceId = :sourceId', {
        sourceId: input.sourceId,
      })
      .andWhere('observation.observationType = :observationType', {
        observationType: input.observationType,
      })
      .andWhere('observation.deletedAt IS NULL')
      .andWhere('observation.validationStatus != :superseded', {
        superseded: ObservationValidationStatus.SUPERSEDED,
      })
      .orderBy('observation.recordedAt', 'DESC')
      .addOrderBy('observation.id', 'DESC')
      .getOne();

    if (existing?.metadata?.payloadHash === payloadHash) {
      return existing;
    }

    let supersedesObservationId: number | null = null;

    if (existing) {
      existing.validationStatus = ObservationValidationStatus.SUPERSEDED;
      existing.metadata = {
        ...(existing.metadata ?? {}),
        supersededAt: new Date().toISOString(),
      };
      await this.observationRepository.save(existing);
      supersedesObservationId = existing.id;

      void this.auditService
        .logAsync({
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.CLINICAL_OBSERVATION,
          resourceId: existing.id,
          membershipId: input.authorMembershipId ?? undefined,
          userId: input.tenantId,
          endpoint: '/system/clinical-context/observation/supersede',
          httpMethod: 'SYSTEM',
          oldValues: {
            validationStatus: ObservationValidationStatus.VALIDATED,
          },
          newValues: {
            validationStatus: ObservationValidationStatus.SUPERSEDED,
          },
          metadata: {
            sourceType: input.sourceType,
            sourceId: input.sourceId,
            observationType: input.observationType,
          },
        })
        .catch(() => undefined);
    }

    const observation = this.observationRepository.create({
      patientId: input.patientId,
      tenantId: input.tenantId,
      departmentId: input.departmentId ?? null,
      encounterType: input.encounterType,
      encounterId: input.encounterId,
      observationType: input.observationType,
      payload,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      recordedAt: input.recordedAt ?? new Date(),
      authorMembershipId: input.authorMembershipId ?? null,
      confirmedByMembershipId:
        input.confirmedByMembershipId ?? input.authorMembershipId ?? null,
      validationStatus:
        input.validationStatus ?? ObservationValidationStatus.VALIDATED,
      supersedesObservationId,
      criticality: input.criticality ?? ClinicalCriticalityLevel.UNKNOWN,
      metadata: {
        ...(input.metadata ?? {}),
        payloadHash,
      },
      payloadHash,
    });

    const saved = await this.observationRepository.save(observation);

    void this.auditService
      .logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.CLINICAL_OBSERVATION,
        resourceId: saved.id,
        membershipId: saved.authorMembershipId ?? undefined,
        userId: saved.tenantId,
        endpoint: '/system/clinical-context/observation',
        httpMethod: 'SYSTEM',
        newValues: {
          patientId: saved.patientId,
          encounterType: saved.encounterType,
          encounterId: saved.encounterId,
          observationType: saved.observationType,
          sourceType: saved.sourceType,
          sourceId: saved.sourceId,
        },
        metadata: {
          validationStatus: saved.validationStatus,
          criticality: saved.criticality,
        },
      })
      .catch(() => undefined);

    return saved;
  }

  toObservationSummary(observation: ClinicalObservation): ObservationSummary {
    return {
      id: observation.id,
      observationType: observation.observationType,
      sourceType: observation.sourceType,
      sourceId: observation.sourceId,
      recordedAt: observation.recordedAt,
      validationStatus: observation.validationStatus,
      summary: this.formatObservationSummary(
        observation.observationType,
        observation.payload,
      ),
      payload: observation.payload,
    };
  }

  private toLatestVitalsSummary(
    observation: ClinicalObservation,
  ): LatestVitalsSummary {
    return {
      ...this.toObservationSummary(observation),
      vitals: observation.payload as SignesVitauxDto,
    };
  }

  private buildScopedQuery(
    patientId: number,
    tenantId: number,
    membership?: StaffMembership,
  ) {
    const query = this.observationRepository
      .createQueryBuilder('observation')
      .where('observation.patientId = :patientId', { patientId })
      .andWhere('observation.tenantId = :tenantId', { tenantId })
      .andWhere('observation.deletedAt IS NULL');

    const accessibleDepartments = getAccessibleDepartmentIds(membership);
    if (accessibleDepartments !== null) {
      if (accessibleDepartments.length === 0) {
        query.andWhere('1 = 0');
        return query;
      }

      query.andWhere(
        '(observation.departmentId IS NULL OR observation.departmentId IN (:...departmentIds))',
        {
          departmentIds: accessibleDepartments,
        },
      );
    }

    return query;
  }

  private formatObservationSummary(
    observationType: ObservationType,
    payload: Record<string, any>,
  ): string {
    if (observationType === ObservationType.VITAL_SIGNS) {
      const vitals = payload as SignesVitauxDto;
      const parts: string[] = [];
      const systolic = vitals.tensionArterielle?.systolique;
      const diastolic = vitals.tensionArterielle?.diastolique;
      if (typeof systolic === 'number' && typeof diastolic === 'number') {
        parts.push(`TA ${systolic}/${diastolic}`);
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
      return parts.join(' • ') || 'Signes vitaux structurés';
    }

    if (observationType === ObservationType.FOLLOWUP_NOTE) {
      return (
        payload.patientState ||
        payload.notes ||
        payload.careProvided ||
        payload.medicationAdministered ||
        'Suivi hospitalisation'
      );
    }

    return payload.summary || payload.notes || 'Observation clinique';
  }

  private sanitizePayload(value: unknown): Record<string, any> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    const output: Record<string, any> = {};

    for (const [key, rawValue] of Object.entries(value)) {
      if (rawValue === undefined) {
        continue;
      }

      if (rawValue === null) {
        output[key] = null;
        continue;
      }

      if (Array.isArray(rawValue)) {
        const filtered = rawValue.filter((item) => item !== undefined);
        if (filtered.length > 0) {
          output[key] = filtered;
        }
        continue;
      }

      if (typeof rawValue === 'object') {
        const nested = this.sanitizePayload(rawValue);
        if (Object.keys(nested).length > 0) {
          output[key] = nested;
        }
        continue;
      }

      output[key] = rawValue;
    }

    return output;
  }

  private stableStringify(value: unknown): string {
    return JSON.stringify(this.sortValue(value));
  }

  private sortValue(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.sortValue(item));
    }

    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, key) => {
          acc[key] = this.sortValue((value as Record<string, unknown>)[key]);
          return acc;
        }, {});
    }

    return value;
  }
}
