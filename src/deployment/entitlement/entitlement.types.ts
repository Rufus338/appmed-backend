// src/deployment/entitlement/entitlement.types.ts
import {
  DeploymentMode,
  LicenseState,
} from '../entities/deployment-profile.entity';

export enum EntitlementModule {
  STAFF = 'staff',
  PATIENTS = 'patients',
  CONSULTATIONS = 'consultations',
  HOSPITALIZATIONS = 'hospitalizations',
  SURGERIES = 'surgeries',
  FOLLOWUPS = 'followups',
}

export const ENTITLEMENT_MODULES: EntitlementModule[] = [
  EntitlementModule.STAFF,
  EntitlementModule.PATIENTS,
  EntitlementModule.CONSULTATIONS,
  EntitlementModule.HOSPITALIZATIONS,
  EntitlementModule.SURGERIES,
  EntitlementModule.FOLLOWUPS,
];

export interface EntitlementFeatures {
  patients: boolean;
  consultations: boolean;
  hospitalizations: boolean;
  pharmacy: boolean;
  messaging: boolean;
  schedule: boolean;
  reports: boolean;
  ai: boolean;
}

export type AiAllowanceSource =
  | 'CLOUD_SUBSCRIPTION'
  | 'LICENSE'
  | 'AI_CONTRACT'
  | 'NONE';

export interface AiAllowance {
  enabled: boolean;
  includedRequests: number | null;
  monthlyBudgetUsd: number | null;
  overageAllowed: boolean;
  modules: string[];
  source: AiAllowanceSource;
  reason?: string;
}

export interface EntitlementSnapshot {
  source: 'CLOUD' | 'ON_PREMISE';
  deploymentMode: DeploymentMode;
  licenseState: LicenseState;
  installationId: string | null;
  licenseId: string | null;
  licenseExpiresAt: Date | null;
  licenseGeneration: number | null;
  features: EntitlementFeatures;
  limits: Record<EntitlementModule, number>;
  ai: AiAllowance;
  writeAllowed: boolean;
}

export const UNLIMITED = -1;

export function defaultEntitlementFeatures(): EntitlementFeatures {
  return {
    patients: true,
    consultations: true,
    hospitalizations: true,
    pharmacy: false,
    messaging: false,
    schedule: false,
    reports: false,
    ai: false,
  };
}

export function buildLimits(
  values: Partial<Record<EntitlementModule, number>>,
  fallback = UNLIMITED,
): Record<EntitlementModule, number> {
  const result = {} as Record<EntitlementModule, number>;
  for (const module of ENTITLEMENT_MODULES) {
    const value = values[module];
    result[module] =
      typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }
  return result;
}
