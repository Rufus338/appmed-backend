import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import {
  ClinicalCriticalityLevel,
  ClinicalFactCategory,
  ClinicalFactPermanence,
  ClinicalFactStatus,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';
import {
  ClinicalAlert,
  ClinicalContextCapabilities,
  ClinicalContextSources,
  ObservationSummary,
} from '../interfaces/clinical-context.interfaces';

export interface PatientClinicalFactProjection {
  id?: number;
  category: ClinicalFactCategory;
  subcategory?: string | null;
  label: string;
  normalizedKey: string;
  status: ClinicalFactStatus;
  permanence: ClinicalFactPermanence;
  severity?: string | null;
  criticality: ClinicalCriticalityLevel;
  onsetDate?: Date | null;
  resolvedAt?: Date | null;
  sourceType: string;
  sourceId: string;
  metadata?: Record<string, any> | null;
  createdAt?: Date | null;
  reviewedAt?: Date | null;
  isStructured: boolean;
}

export interface PatientClinicalContextProjection {
  patientId: number;
  tenantId: number;
  generatedAt: Date;
  contextVersion: string;
  contextSummary: string;
  patientSummary: {
    fullName: string;
    age: number | null;
    bloodType?: string | null;
    allergiesCount: number;
    problemCount: number;
    bmi?: number | null;
  };
  allergies: string[];
  problemList: PatientClinicalFactProjection[];
  activeFacts: PatientClinicalFactProjection[];
  latestVitals?: {
    vitals: SignesVitauxDto;
    recordedAt: Date;
    sourceType: string;
    sourceId: string;
    validationStatus?: ObservationValidationStatus | null;
    summary: string;
  } | null;
  recentTriage?: ObservationSummary | null;
  recentObservations: ObservationSummary[];
  alerts: ClinicalAlert[];
  capabilities: ClinicalContextCapabilities;
  sources: ClinicalContextSources;
}
