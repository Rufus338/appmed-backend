import { FeatureFlagService } from '../../common/services/feature-flag.service';

export const ClinicalContextFeatureFlags = {
  ENGINE: 'CLINICAL_CONTEXT_ENGINE',
  READ: 'CLINICAL_CONTEXT_READ',
  SHADOW_WRITE: 'CLINICAL_CONTEXT_SHADOW_WRITE',
  WAITING_QUEUE_TRIAGE: 'CLINICAL_CONTEXT_WAITING_QUEUE_TRIAGE',
  PROBLEM_LIST: 'CLINICAL_CONTEXT_PROBLEM_LIST',
  SNAPSHOTS: 'CLINICAL_CONTEXT_SNAPSHOTS',
  ALERTS: 'CLINICAL_CONTEXT_ALERTS',
  MOBILE_CACHE: 'CLINICAL_CONTEXT_MOBILE_CACHE',
  CACHE: 'CLINICAL_CONTEXT_CACHE',

  COMPAT_ENABLED: 'clinical_context_enabled',
  COMPAT_SHADOW_WRITE: 'clinical_shadow_write_enabled',
  COMPAT_CACHE: 'clinical_context_cache_enabled',
  COMPAT_ALERTS: 'clinical_context_alerts_enabled',
} as const;

export type ClinicalContextFeatureFlag =
  (typeof ClinicalContextFeatureFlags)[keyof typeof ClinicalContextFeatureFlags];

function isAnyEnabled(
  featureFlags: FeatureFlagService,
  ...flags: readonly string[]
): boolean {
  return flags.some((flag) => featureFlags.isEnabled(flag));
}

export function isClinicalContextEngineEnabled(
  featureFlags: FeatureFlagService,
): boolean {
  return isAnyEnabled(
    featureFlags,
    ClinicalContextFeatureFlags.ENGINE,
    ClinicalContextFeatureFlags.COMPAT_ENABLED,
  );
}

export function isClinicalContextReadEnabled(
  featureFlags: FeatureFlagService,
): boolean {
  return (
    isClinicalContextEngineEnabled(featureFlags) ||
    isAnyEnabled(featureFlags, ClinicalContextFeatureFlags.READ)
  );
}

export function isClinicalShadowWriteEnabled(
  featureFlags: FeatureFlagService,
): boolean {
  return (
    isClinicalContextEngineEnabled(featureFlags) &&
    isAnyEnabled(
      featureFlags,
      ClinicalContextFeatureFlags.SHADOW_WRITE,
      ClinicalContextFeatureFlags.COMPAT_SHADOW_WRITE,
    )
  );
}

export function isClinicalContextCacheEnabled(
  featureFlags: FeatureFlagService,
): boolean {
  return isAnyEnabled(
    featureFlags,
    ClinicalContextFeatureFlags.CACHE,
    ClinicalContextFeatureFlags.MOBILE_CACHE,
    ClinicalContextFeatureFlags.COMPAT_CACHE,
  );
}

export function isClinicalContextAlertsEnabled(
  featureFlags: FeatureFlagService,
): boolean {
  return isAnyEnabled(
    featureFlags,
    ClinicalContextFeatureFlags.ALERTS,
    ClinicalContextFeatureFlags.COMPAT_ALERTS,
  );
}

export function getClinicalContextCapabilities(
  featureFlags: FeatureFlagService,
) {
  return {
    engineEnabled: isClinicalContextEngineEnabled(featureFlags),
    readEnabled: isClinicalContextReadEnabled(featureFlags),
    shadowWriteEnabled: isClinicalShadowWriteEnabled(featureFlags),
    cacheEnabled: isClinicalContextCacheEnabled(featureFlags),
    alertsEnabled: isClinicalContextAlertsEnabled(featureFlags),
    snapshotsEnabled: featureFlags.isEnabled(
      ClinicalContextFeatureFlags.SNAPSHOTS,
    ),
    problemListEnabled:
      featureFlags.isEnabled(ClinicalContextFeatureFlags.PROBLEM_LIST) ||
      isClinicalContextEngineEnabled(featureFlags),
    triageEnabled: featureFlags.isEnabled(
      ClinicalContextFeatureFlags.WAITING_QUEUE_TRIAGE,
    ),
  };
}
