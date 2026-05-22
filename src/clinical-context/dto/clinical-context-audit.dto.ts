// src/clinical-context/dto/clinical-context-audit.dto.ts
import {
  IsUUID,
  IsNotEmpty,
  IsEnum,
  IsString,
  IsOptional,
  IsISO8601,
} from 'class-validator';

export enum ClinicalContextSourceType {
  CONSULTATION = 'CONSULTATION',
  HOSPITALIZATION = 'HOSPITALIZATION',
  MOBILE = 'MOBILE',
  WEB = 'WEB',
  OFFLINE_SYNC = 'OFFLINE_SYNC',
  SYSTEM = 'SYSTEM',
}

export enum DataSource {
  LIVE = 'live',
  CACHE = 'cache',
  OFFLINE = 'offline',
}

export enum FreshnessStatus {
  FRESH = 'fresh',
  STALE = 'stale',
  CRITICAL_STALE = 'critical_stale',
}

/**
 * DTO for audit logging a clinical context access
 * Captures full forensic context
 */
export class ClinicalContextAccessAuditDto {
  @IsUUID('4')
  @IsNotEmpty()
  tenantId: string = '';

  @IsUUID('4')
  @IsNotEmpty()
  userId: string = '';

  @IsNotEmpty()
  patientId: number = 0;

  @IsEnum(ClinicalContextSourceType)
  @IsNotEmpty()
  sourceType: ClinicalContextSourceType = ClinicalContextSourceType.SYSTEM;

  @IsString()
  @IsNotEmpty()
  contextVersion: string = ''; // Version hash from backend

  @IsEnum(FreshnessStatus)
  @IsNotEmpty()
  freshnessStatus: FreshnessStatus = FreshnessStatus.FRESH;

  @IsEnum(DataSource)
  @IsNotEmpty()
  dataSource: DataSource = DataSource.LIVE; // Where data came from

  @IsUUID('4')
  @IsNotEmpty()
  chainId: string = ''; // For forensic chain linking

  @IsOptional()
  @IsString()
  userAgent?: string; // User agent for tracking device/app version

  @IsOptional()
  @IsString()
  appVersion?: string; // Mobile app version

  @IsOptional()
  @IsISO8601()
  timestamp?: string;
}

/**
 * DTO for context freshness metadata
 * Sent to client for UI display
 */
export class ClinicalContextFreshnessDto {
  lastServerSyncAt: Date | null = null;
  cachedAt: Date | null = null;
  ageInMinutes: number = 0;
  freshnessStatus: FreshnessStatus = FreshnessStatus.FRESH;
  source: DataSource = DataSource.LIVE;
  isStale: boolean = false;
  isCriticalStale: boolean = false;
  uiMessage: string | null = null;
  shouldRecommendRefresh: boolean = false;
  cacheInvalidationDeadline: Date | null = null;
}

/**
 * DTO for clinical context with freshness + audit metadata
 * Enhanced version for enterprise deployments
 */
export class PatientClinicalContextWithMetadataDto {
  // Existing context fields
  patientId: number = 0;
  tenantId: string = '';
  generatedAt: string = '';
  contextVersion: string = '';
  patientSummary: any = {};
  allergies: string[] = [];
  problemList: any[] = [];
  latestVitals: any = null;
  alerts: any[] = [];
  isStale: boolean = false;

  // NEW: Freshness metadata
  freshness: ClinicalContextFreshnessDto = new ClinicalContextFreshnessDto();

  // NEW: Audit metadata (minimal, for transparency)
  auditMetadata?: {
    lastAccessedAt: Date;
    lastAccessedBy: string;
    accessCount: number; // Total accesses in this session
    forensicChainId: string;
  };
}
