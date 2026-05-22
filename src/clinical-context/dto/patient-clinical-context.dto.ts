import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import {
  ClinicalCriticalityLevel,
  ClinicalFactCategory,
  ClinicalFactPermanence,
  ClinicalFactStatus,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';

export class PatientClinicalSummaryDto {
  @ApiProperty()
  fullName!: string;

  @ApiPropertyOptional({ nullable: true })
  age!: number | null;

  @ApiPropertyOptional({ nullable: true })
  bloodType?: string | null;

  @ApiProperty()
  allergiesCount!: number;

  @ApiProperty()
  problemCount!: number;

  @ApiPropertyOptional({ nullable: true })
  bmi?: number | null;
}

export class PatientClinicalFactItemDto {
  @ApiPropertyOptional()
  id?: number;

  @ApiProperty({ enum: ClinicalFactCategory })
  category!: ClinicalFactCategory;

  @ApiPropertyOptional({ nullable: true })
  subcategory?: string | null;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  normalizedKey!: string;

  @ApiProperty({ enum: ClinicalFactStatus })
  status!: ClinicalFactStatus;

  @ApiProperty({ enum: ClinicalFactPermanence })
  permanence!: ClinicalFactPermanence;

  @ApiPropertyOptional({ nullable: true })
  severity?: string | null;

  @ApiProperty({ enum: ClinicalCriticalityLevel })
  criticality!: ClinicalCriticalityLevel;

  @ApiPropertyOptional({ nullable: true })
  onsetDate?: Date | null;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt?: Date | null;

  @ApiProperty()
  sourceType!: string;

  @ApiProperty()
  sourceId!: string;

  @ApiPropertyOptional({ nullable: true, type: Object })
  metadata?: Record<string, any> | null;

  @ApiPropertyOptional({ nullable: true })
  createdAt?: Date | null;

  @ApiPropertyOptional({ nullable: true })
  reviewedAt?: Date | null;

  @ApiProperty()
  isStructured!: boolean;
}

export class ClinicalAlertDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ enum: ClinicalCriticalityLevel })
  criticality!: ClinicalCriticalityLevel;

  @ApiPropertyOptional({ nullable: true })
  sourceType?: string | null;

  @ApiPropertyOptional({ nullable: true })
  sourceId?: string | null;

  @ApiPropertyOptional({ nullable: true, type: Object })
  metadata?: Record<string, any> | null;
}

export class ClinicalObservationSummaryDto {
  @ApiPropertyOptional()
  id?: number;

  @ApiProperty({ enum: ObservationType })
  observationType!: ObservationType;

  @ApiProperty()
  sourceType!: string;

  @ApiProperty()
  sourceId!: string;

  @ApiProperty()
  recordedAt!: Date;

  @ApiPropertyOptional({ enum: ObservationValidationStatus, nullable: true })
  validationStatus?: ObservationValidationStatus | null;

  @ApiProperty()
  summary!: string;

  @ApiPropertyOptional({ nullable: true, type: Object })
  payload?: Record<string, any> | null;
}

export class LatestVitalsDto {
  @ApiProperty({ type: SignesVitauxDto })
  vitals!: SignesVitauxDto;

  @ApiProperty()
  recordedAt!: Date;

  @ApiProperty()
  sourceType!: string;

  @ApiProperty()
  sourceId!: string;

  @ApiPropertyOptional({ enum: ObservationValidationStatus, nullable: true })
  validationStatus?: ObservationValidationStatus | null;

  @ApiProperty()
  summary!: string;
}

export class PatientClinicalContextCapabilitiesDto {
  @ApiProperty()
  engineEnabled!: boolean;

  @ApiProperty()
  readEnabled!: boolean;

  @ApiProperty()
  shadowWriteEnabled!: boolean;

  @ApiProperty()
  cacheEnabled!: boolean;

  @ApiProperty()
  alertsEnabled!: boolean;

  @ApiProperty()
  snapshotsEnabled!: boolean;

  @ApiProperty()
  problemListEnabled!: boolean;

  @ApiProperty()
  triageEnabled!: boolean;
}

export class PatientClinicalContextSourcesDto {
  @ApiProperty()
  usedStructuredFacts!: boolean;

  @ApiProperty()
  usedStructuredObservations!: boolean;

  @ApiProperty()
  usedLegacyFallback!: boolean;

  @ApiPropertyOptional({ nullable: true })
  latestVitalsSourceType?: string | null;

  @ApiPropertyOptional({ nullable: true })
  latestVitalsSourceId?: string | null;
}

export class PatientClinicalContextDto {
  @ApiProperty()
  patientId!: number;

  @ApiProperty()
  tenantId!: number;

  @ApiProperty()
  generatedAt!: Date;

  @ApiProperty()
  contextVersion!: string;

  @ApiProperty()
  contextSummary!: string;

  @ApiProperty({ type: PatientClinicalSummaryDto })
  patientSummary!: PatientClinicalSummaryDto;

  @ApiProperty({ type: [String] })
  allergies!: string[];

  @ApiProperty({ type: [PatientClinicalFactItemDto] })
  problemList!: PatientClinicalFactItemDto[];

  @ApiProperty({ type: [PatientClinicalFactItemDto] })
  activeFacts!: PatientClinicalFactItemDto[];

  @ApiPropertyOptional({ type: LatestVitalsDto, nullable: true })
  latestVitals?: LatestVitalsDto | null;

  @ApiPropertyOptional({ type: ClinicalObservationSummaryDto, nullable: true })
  recentTriage?: ClinicalObservationSummaryDto | null;

  @ApiProperty({ type: [ClinicalObservationSummaryDto] })
  recentObservations!: ClinicalObservationSummaryDto[];

  @ApiProperty({ type: [ClinicalAlertDto] })
  alerts!: ClinicalAlertDto[];

  @ApiProperty({ type: PatientClinicalContextCapabilitiesDto })
  capabilities!: PatientClinicalContextCapabilitiesDto;

  @ApiProperty({ type: PatientClinicalContextSourcesDto })
  sources!: PatientClinicalContextSourcesDto;
}
