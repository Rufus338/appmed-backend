import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  UseGuards,
  Logger,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FeatureFlagsService, ClinicalContextFeatureFlags } from '../services/feature-flags.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

/**
 * Clinical Context Feature Flags Controller
 *
 * Exposes feature flag state to frontend and mobile clients.
 * All endpoints are authenticated to prevent public disclosure of feature strategy.
 *
 * Frontend/Mobile Caching Strategy:
 * - RTK Query: Cache with 5-minute TTL + WebSocket invalidation
 * - Mobile Hive: Cache with 5-minute TTL + WebSocket invalidation
 * - Fallback: Use stale cache if network unavailable
 */
@Controller('api/feature-flags')
@ApiTags('Feature Flags')
@UseGuards(JwtAuthGuard)
export class FeatureFlagsController {
  private readonly logger = new Logger(FeatureFlagsController.name);

  constructor(private readonly featureFlagsService: FeatureFlagsService) {}

  /**
   * GET /api/feature-flags/clinical-context
   *
   * Returns the current state of all Clinical Continuity Engine feature flags.
   *
   * Response includes all 10 clinical context features:
   * - clinicalContextEnabled: Enable/disable entire feature
   * - clinicalAlertsEnabled: Enable/disable clinical alert rendering
   * - clinicalRecentVitalsEnabled: Enable/disable vitals display
   * - clinicalProblemListEnabled: Enable/disable problem list
   * - clinicalFreshnessEnabled: Enable/disable data freshness indicators
   * - clinicalDiffEnabled: Enable/disable change detection UI
   * - clinicalShadowWritesEnabled: Enable/disable shadow write queue (Wave 2B)
   * - clinicalAuditEnabled: Enable/disable audit trail logging
   * - clinicalRbacEnabled: Enable/disable role-based field masking
   * - breakGlassAccessEnabled: Enable/disable emergency access system
   *
   * Used by:
   * - React frontend: RTK Query hook + Redux sync
   * - Flutter mobile: Riverpod provider + Hive sync
   *
   * @returns ClinicalContextFeatureFlags object
   */
  @Get('clinical-context')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Clinical Context Feature Flags',
    description: 'Returns the current feature flag state for the Clinical Continuity Engine',
  })
  @ApiResponse({
    status: 200,
    description: 'Feature flags retrieved successfully',
    schema: {
      type: 'object',
      properties: {
        clinicalContextEnabled: { type: 'boolean' },
        clinicalAlertsEnabled: { type: 'boolean' },
        clinicalRecentVitalsEnabled: { type: 'boolean' },
        clinicalProblemListEnabled: { type: 'boolean' },
        clinicalFreshnessEnabled: { type: 'boolean' },
        clinicalDiffEnabled: { type: 'boolean' },
        clinicalShadowWritesEnabled: { type: 'boolean' },
        clinicalAuditEnabled: { type: 'boolean' },
        clinicalRbacEnabled: { type: 'boolean' },
        breakGlassAccessEnabled: { type: 'boolean' },
      },
    },
  })
  getFeatureFlags(): ClinicalContextFeatureFlags {
    try {
      const flags = this.featureFlagsService.getFeatureFlags();
      this.logger.debug('Feature flags retrieved successfully');
      return flags;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to retrieve feature flags: ${errorMessage}`);
      // Return safe defaults if service fails
      return {
        clinicalContextEnabled: false,
        clinicalAlertsEnabled: false,
        clinicalRecentVitalsEnabled: false,
        clinicalProblemListEnabled: false,
        clinicalFreshnessEnabled: false,
        clinicalDiffEnabled: false,
        clinicalShadowWritesEnabled: false,
        clinicalAuditEnabled: false,
        clinicalRbacEnabled: false,
        breakGlassAccessEnabled: false,
      };
    }
  }

  /**
   * GET /api/feature-flags/clinical-context/raw
   *
   * Internal endpoint for debugging feature flag state.
   * Returns raw configuration without caching.
   *
   * @returns Raw feature flag values
   */
  @Get('clinical-context/raw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Raw Feature Flags (Debug)',
    description: 'Returns uncached feature flag values for debugging',
  })
  getRawFeatureFlags(): ClinicalContextFeatureFlags {
    return this.featureFlagsService.getFeatureFlags();
  }

  /**
   * GET /api/feature-flags/clinical-context/{featureName}
   *
   * Check if a specific feature is enabled.
   *
   * @param featureName - Feature name (e.g., 'clinicalAlertsEnabled')
   * @returns Object with enabled state
   */
  @Get('clinical-context/:featureName')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check Specific Feature Flag',
    description: 'Returns the state of a specific feature flag',
  })
  checkFeatureFlag(featureName: string): { featureName: string; enabled: boolean } {
    try {
      const flags = this.featureFlagsService.getFeatureFlags();
      const key = featureName as keyof ClinicalContextFeatureFlags;

      if (!(key in flags)) {
        this.logger.warn(`Unknown feature flag requested: ${featureName}`);
        return { featureName, enabled: false };
      }

      return {
        featureName,
        enabled: flags[key],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to check feature flag: ${errorMessage}`);
      return { featureName, enabled: false };
    }
  }

  /**
   * GET /api/feature-flags/health
   *
   * Health check endpoint for feature flag service.
   * Used by client SDKs to validate configuration.
   *
   * @returns Health status
   */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Feature Flags Service Health',
    description: 'Returns health status of feature flag service',
  })
  getHealth(): { status: 'OK'; timestamp: string } {
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
    };
  }
}
