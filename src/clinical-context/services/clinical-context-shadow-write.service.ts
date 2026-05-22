import { Injectable } from '@nestjs/common';
import { Consultation } from '../../consultation/consultation.entity';
import {
  FollowUpType,
  HospitalizationFollowUp,
} from '../../hospitalization/hospitalization-followup.entity';
import { Hospitalization } from '../../hospitalization/hospitalization.entity';
import {
  ClinicalCriticalityLevel,
  EncounterType,
  ObservationSourceType,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';
import {
  isClinicalContextEngineEnabled,
  isClinicalShadowWriteEnabled,
} from '../feature-flags/clinical-context-feature-flags';
import { ClinicalContextIntegrityMonitor } from '../integrity/clinical-context-integrity.monitor';
import { ClinicalContextCacheRepository } from '../repositories/clinical-context-cache.repository';
import { ClinicalObservationService } from './clinical-observation.service';
import { FeatureFlagService } from '../../common/services/feature-flag.service';

@Injectable()
export class ClinicalContextShadowWriteService {
  constructor(
    private readonly featureFlags: FeatureFlagService,
    private readonly observationService: ClinicalObservationService,
    private readonly integrityMonitor: ClinicalContextIntegrityMonitor,
    private readonly cacheRepository: ClinicalContextCacheRepository,
  ) {}

  scheduleConsultationShadowWrite(consultation: Consultation): void {
    void this.shadowConsultation(consultation).catch((error) => {
      this.integrityMonitor.recordShadowWriteFailure({
        tenantId: consultation.userId,
        membershipId:
          consultation.createdByMembershipId ??
          consultation.medecinMembershipId,
        patientId: consultation.patientId,
        sourceType: ObservationSourceType.CONSULTATION,
        sourceId: String(consultation.id),
        error,
      });
    });
  }

  scheduleHospitalizationFollowUpShadowWrite(params: {
    followUp: HospitalizationFollowUp;
    hospitalization: Hospitalization;
  }): void {
    void this.shadowHospitalizationFollowUp(params).catch((error) => {
      this.integrityMonitor.recordShadowWriteFailure({
        tenantId: params.hospitalization.user?.id,
        membershipId:
          params.followUp.createdByMembershipId ??
          params.followUp.staffMembershipId,
        patientId: params.hospitalization.patient?.id,
        sourceType: ObservationSourceType.HOSPITALIZATION_FOLLOWUP,
        sourceId: String(params.followUp.id),
        error,
      });
    });
  }

  private async shadowConsultation(consultation: Consultation): Promise<void> {
    if (
      !isClinicalContextEngineEnabled(this.featureFlags) ||
      !isClinicalShadowWriteEnabled(this.featureFlags)
    ) {
      return;
    }

    if (!consultation.id || !consultation.patientId || !consultation.userId) {
      this.integrityMonitor.recordPayloadAnomaly({
        tenantId: consultation.userId,
        membershipId:
          consultation.createdByMembershipId ??
          consultation.medecinMembershipId,
        patientId: consultation.patientId,
        sourceType: ObservationSourceType.CONSULTATION,
        sourceId: String(consultation.id ?? 'unknown'),
        reason: 'Consultation shadow write sans patientId/userId/id',
      });
      return;
    }

    if (!consultation.signesVitaux) {
      return;
    }

    const saved = await this.observationService.upsertShadowObservation({
      patientId: consultation.patientId,
      tenantId: consultation.userId,
      departmentId: consultation.departmentId ?? null,
      encounterType: EncounterType.CONSULTATION,
      encounterId: consultation.id,
      observationType: ObservationType.VITAL_SIGNS,
      sourceType: ObservationSourceType.CONSULTATION,
      sourceId: String(consultation.id),
      payload: consultation.signesVitaux as Record<string, any>,
      recordedAt:
        consultation.updatedAt ?? consultation.createdAt ?? new Date(),
      authorMembershipId:
        consultation.createdByMembershipId ??
        consultation.medecinMembershipId ??
        null,
      confirmedByMembershipId:
        consultation.createdByMembershipId ??
        consultation.medecinMembershipId ??
        null,
      validationStatus: ObservationValidationStatus.VALIDATED,
      criticality: this.mapConsultationCriticality(consultation.niveauUrgence),
      metadata: {
        domain: 'consultation',
        isValidated: consultation.isValidated ?? false,
        niveauUrgence: consultation.niveauUrgence ?? null,
      },
    });

    if (saved) {
      await this.cacheRepository.bumpVersion(
        consultation.userId,
        consultation.patientId,
      );
    }
  }

  private async shadowHospitalizationFollowUp(params: {
    followUp: HospitalizationFollowUp;
    hospitalization: Hospitalization;
  }): Promise<void> {
    const { followUp, hospitalization } = params;

    if (
      !isClinicalContextEngineEnabled(this.featureFlags) ||
      !isClinicalShadowWriteEnabled(this.featureFlags)
    ) {
      return;
    }

    const tenantId = hospitalization.user?.id;
    const patientId = hospitalization.patient?.id;

    if (!followUp.id || !tenantId || !patientId || !hospitalization.id) {
      this.integrityMonitor.recordPayloadAnomaly({
        tenantId,
        membershipId:
          followUp.createdByMembershipId ?? followUp.staffMembershipId,
        patientId,
        sourceType: ObservationSourceType.HOSPITALIZATION_FOLLOWUP,
        sourceId: String(followUp.id ?? 'unknown'),
        reason: 'Follow-up shadow write incomplet',
      });
      return;
    }

    const vitalsPayload = this.buildFollowUpVitalsPayload(followUp);
    const hasVitals = Object.keys(vitalsPayload).length > 0;

    const payload = hasVitals
      ? vitalsPayload
      : this.buildFollowUpNotePayload(followUp);

    if (Object.keys(payload).length === 0) {
      return;
    }

    const observationType = hasVitals
      ? ObservationType.VITAL_SIGNS
      : ObservationType.FOLLOWUP_NOTE;

    const saved = await this.observationService.upsertShadowObservation({
      patientId,
      tenantId,
      departmentId: hospitalization.department?.id ?? null,
      encounterType: EncounterType.HOSPITALIZATION,
      encounterId: hospitalization.id,
      observationType,
      sourceType: ObservationSourceType.HOSPITALIZATION_FOLLOWUP,
      sourceId: String(followUp.id),
      payload,
      recordedAt: followUp.dateTime ?? followUp.updatedAt ?? followUp.createdAt,
      authorMembershipId:
        followUp.createdByMembershipId ?? followUp.staffMembershipId ?? null,
      confirmedByMembershipId:
        followUp.createdByMembershipId ?? followUp.staffMembershipId ?? null,
      validationStatus: ObservationValidationStatus.VALIDATED,
      criticality: this.mapFollowUpCriticality(followUp),
      metadata: {
        domain: 'hospitalization-followup',
        followUpType: followUp.type ?? null,
        alertDoctor: followUp.alertDoctor,
        alertReason: followUp.alertReason ?? null,
      },
    });

    if (saved) {
      await this.cacheRepository.bumpVersion(tenantId, patientId);
    }
  }

  private buildFollowUpVitalsPayload(
    followUp: HospitalizationFollowUp,
  ): Record<string, any> {
    const payload: Record<string, any> = {};

    const bloodPressure = this.parseBloodPressure(followUp.bloodPressure);
    if (
      bloodPressure.systolique !== undefined ||
      bloodPressure.diastolique !== undefined
    ) {
      payload.tensionArterielle = {
        systolique: bloodPressure.systolique,
        diastolique: bloodPressure.diastolique,
      };
    }

    if (typeof followUp.temperature === 'number') {
      payload.temperature = { valeur: followUp.temperature };
    }

    if (typeof followUp.heartRate === 'number') {
      payload.frequenceCardiaque = { valeur: followUp.heartRate };
    }

    if (typeof followUp.respiratoryRate === 'number') {
      payload.frequenceRespiratoire = { valeur: followUp.respiratoryRate };
    }

    if (typeof followUp.oxygenSaturation === 'number') {
      payload.saturationOxygene = { valeur: followUp.oxygenSaturation };
    }

    if (typeof followUp.glucoseLevel === 'number') {
      payload.glycemie = { valeur: followUp.glucoseLevel };
    }

    if (typeof followUp.painLevel === 'string') {
      payload.douleur = {
        score: this.parsePainScore(followUp.painLevel),
        localisation: followUp.painLevel,
      };
    }

    return payload;
  }

  private buildFollowUpNotePayload(
    followUp: HospitalizationFollowUp,
  ): Record<string, any> {
    const payload: Record<string, any> = {};

    if (followUp.notes) {
      payload.notes = followUp.notes;
    }
    if (followUp.patientState) {
      payload.patientState = followUp.patientState;
    }
    if (followUp.medicationAdministered) {
      payload.medicationAdministered = followUp.medicationAdministered;
    }
    if (followUp.careProvided) {
      payload.careProvided = followUp.careProvided;
    }
    if (followUp.alertDoctor) {
      payload.alertDoctor = true;
      payload.alertReason = followUp.alertReason ?? null;
    }
    if (followUp.type) {
      payload.followUpType = followUp.type;
    }

    return payload;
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
    return match ? Number(match[0]) : undefined;
  }

  private mapConsultationCriticality(
    niveauUrgence?: string | null,
  ): ClinicalCriticalityLevel {
    switch (niveauUrgence) {
      case 'CRITIQUE':
        return ClinicalCriticalityLevel.CRITICAL;
      case 'ELEVEE':
        return ClinicalCriticalityLevel.HIGH;
      case 'MODEREE':
        return ClinicalCriticalityLevel.MODERATE;
      case 'FAIBLE':
        return ClinicalCriticalityLevel.LOW;
      default:
        return ClinicalCriticalityLevel.UNKNOWN;
    }
  }

  private mapFollowUpCriticality(
    followUp: HospitalizationFollowUp,
  ): ClinicalCriticalityLevel {
    if (
      followUp.alertDoctor ||
      followUp.type === FollowUpType.URGENT_INTERVENTION
    ) {
      return ClinicalCriticalityLevel.HIGH;
    }

    if (followUp.type === FollowUpType.VITAL_SIGNS) {
      return ClinicalCriticalityLevel.MODERATE;
    }

    return ClinicalCriticalityLevel.LOW;
  }
}
