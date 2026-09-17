// src/deployment/license/license.types.ts
import type {
  LicenseAiEntitlement,
  LicenseFeatures,
  LicenseLimits,
} from '../entities/deployment-license.entity';

export enum LicenseVerificationStatus {
  VALID = 'VALID',
  IN_GRACE = 'IN_GRACE',
  EXPIRED = 'EXPIRED',
  NOT_YET_VALID = 'NOT_YET_VALID',
  SIGNATURE_INVALID = 'SIGNATURE_INVALID',
  UNKNOWN_KEY = 'UNKNOWN_KEY',
  MALFORMED_PAYLOAD = 'MALFORMED_PAYLOAD',
  INSTALLATION_MISMATCH = 'INSTALLATION_MISMATCH',
  FINGERPRINT_MISMATCH = 'FINGERPRINT_MISMATCH',
  GENERATION_ROLLBACK = 'GENERATION_ROLLBACK',
}

export interface LicensePayload {
  license_id: string;
  key_id: string;
  license_type: string;
  edition?: string | null;
  structure_public_id?: string | null;
  installation_id: string;
  install_fingerprint?: string | null;
  deployment_mode: string;
  issued_at: string;
  not_before: string;
  expires_at: string;
  grace_period_days: number;
  license_generation: number;
  features?: LicenseFeatures | null;
  limits?: LicenseLimits | null;
  ai_entitlement?: LicenseAiEntitlement | null;
}

export interface LicenseVerificationInput {
  keyId?: string | null;
  payloadRaw: string;
  signature: string;
}

export interface LicenseVerificationContext {
  installationId?: string | null;
  installFingerprint?: string | null;
  now?: Date;
  currentGenerationHwm?: number | null;
}

export interface LicenseVerificationResult {
  valid: boolean;
  status: LicenseVerificationStatus;
  reason: string;
  payload?: LicensePayload;
}
