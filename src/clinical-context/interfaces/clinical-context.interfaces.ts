import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import {
  ClinicalCriticalityLevel,
  EncounterType,
  ObservationSourceType,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';

export interface ClinicalAlert {
  code: string;
  label: string;
  criticality: ClinicalCriticalityLevel;
  sourceType?: string | null;
  sourceId?: string | null;
  metadata?: Record<string, any> | null;
}

export interface ObservationSummary {
  id?: number;
  observationType: ObservationType;
  sourceType: string;
  sourceId: string;
  recordedAt: Date;
  validationStatus?: ObservationValidationStatus | null;
  summary: string;
  payload?: Record<string, any> | null;
}

export interface LatestVitalsSummary extends ObservationSummary {
  vitals: SignesVitauxDto;
}

export interface ClinicalContextCapabilities {
  engineEnabled: boolean;
  readEnabled: boolean;
  shadowWriteEnabled: boolean;
  cacheEnabled: boolean;
  alertsEnabled: boolean;
  snapshotsEnabled: boolean;
  problemListEnabled: boolean;
  triageEnabled: boolean;
}

export interface ClinicalContextSources {
  usedStructuredFacts: boolean;
  usedStructuredObservations: boolean;
  usedLegacyFallback: boolean;
  latestVitalsSourceType?: string | null;
  latestVitalsSourceId?: string | null;
}

export interface ShadowObservationInput {
  patientId: number;
  tenantId: number;
  departmentId?: number | null;
  encounterType: EncounterType;
  encounterId: number;
  observationType: ObservationType;
  sourceType: ObservationSourceType;
  sourceId: string;
  payload: Record<string, any>;
  recordedAt?: Date | null;
  authorMembershipId?: string | null;
  confirmedByMembershipId?: string | null;
  validationStatus?: ObservationValidationStatus;
  criticality?: ClinicalCriticalityLevel;
  metadata?: Record<string, any> | null;
}

export interface LegacyVitalsCandidate {
  recordedAt: Date;
  sourceType: string;
  sourceId: string;
  vitals: SignesVitauxDto;
  summary: string;
  authorMembershipId?: string | null;
  validationStatus?: ObservationValidationStatus | null;
}
