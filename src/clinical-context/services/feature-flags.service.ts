import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';

export interface ClinicalContextFeatureFlags {
  clinicalContextEnabled: boolean;
  clinicalAlertsEnabled: boolean;
  clinicalRecentVitalsEnabled: boolean;
  clinicalProblemListEnabled: boolean;
  clinicalFreshnessEnabled: boolean;
  clinicalDiffEnabled: boolean;
  clinicalShadowWritesEnabled: boolean;
  clinicalAuditEnabled: boolean;
  clinicalRbacEnabled: boolean;
  breakGlassAccessEnabled: boolean;
}

@Injectable()
export class FeatureFlagsService {
  private readonly logger = new Logger(FeatureFlagsService.name);

  constructor(private configService: ConfigService) {}

  /**
   * Get feature flags for the Clinical Continuity Engine.
   * These flags control whether features are available to frontend/mobile clients.
   * 
   * All flags default to disabled (false) in production for phased rollout.
   * Backend administrators can enable features per environment.
   * 
   * @returns Clinical Context Feature Flags state
   */
  getFeatureFlags(): ClinicalContextFeatureFlags {
    return {
      clinicalContextEnabled: this.getFlag('CLINICAL_CONTEXT_ENABLED', false),
      clinicalAlertsEnabled: this.getFlag('CLINICAL_ALERTS_ENABLED', false),
      clinicalRecentVitalsEnabled: this.getFlag('CLINICAL_RECENT_VITALS_ENABLED', false),
      clinicalProblemListEnabled: this.getFlag('CLINICAL_PROBLEM_LIST_ENABLED', false),
      clinicalFreshnessEnabled: this.getFlag('CLINICAL_FRESHNESS_ENABLED', false),
      clinicalDiffEnabled: this.getFlag('CLINICAL_DIFF_ENABLED', false),
      clinicalShadowWritesEnabled: this.getFlag('CLINICAL_SHADOW_WRITES_ENABLED', false),
      clinicalAuditEnabled: this.getFlag('CLINICAL_AUDIT_ENABLED', false),
      clinicalRbacEnabled: this.getFlag('CLINICAL_RBAC_ENABLED', false),
      breakGlassAccessEnabled: this.getFlag('BREAK_GLASS_ACCESS_ENABLED', false),
    };
  }

  /**
   * Get a specific feature flag value.
   * Can be toggled via environment variables or configuration service.
   * 
   * @param flagName - Environment variable name (e.g., 'CLINICAL_CONTEXT_ENABLED')
   * @param defaultValue - Default if not configured
   * @returns Flag value
   */
  getFlag(flagName: string, defaultValue: boolean): boolean {
    const value = this.configService.get<string>(flagName);
    
    if (value === undefined) {
      return defaultValue;
    }

    // Handle string boolean representations
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true' || value === '1';
    }

    return Boolean(value);
  }

  /**
   * Check if a specific feature is enabled.
   * Used internally by services to gate feature behavior.
   * 
   * @param feature - Feature flag key
   * @returns Whether feature is enabled
   */
  isFeatureEnabled(feature: keyof ClinicalContextFeatureFlags): boolean {
    const flags = this.getFeatureFlags();
    return flags[feature];
  }

  /**
   * Get a feature flag with a specific role/tenant override.
   * For advanced use cases where features should be available to specific roles.
   * 
   * @param feature - Feature flag key
   * @param roleOverride - Optional role to check specific permissions
   * @returns Whether feature is enabled for the role
   */
  isFeatureEnabledForRole(
    feature: keyof ClinicalContextFeatureFlags,
    roleOverride?: string,
  ): boolean {
    const baseFlag = this.isFeatureEnabled(feature);
    
    // If base feature is disabled, return false regardless of role
    if (!baseFlag) {
      return false;
    }

    // Role-based overrides can be added here
    // For now, simple pass-through
    return true;
  }
}
