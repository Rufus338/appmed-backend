import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsRollupDimensionType } from '../entities/analytics-daily-metric.entity';

/**
 * ⏰ Rollups nocturnes et rafraîchissement hebdomadaire des vues matérialisées.
 *
 * Rien ne s'exécute tant que `ANALYTICS_ROLLUPS_ENABLED` est faux : le cron
 * sort immédiatement. Aucun travail lourd n'est déclenché au démarrage.
 */
@Injectable()
export class AnalyticsRollupCronService {
  private readonly logger = new Logger(AnalyticsRollupCronService.name);

  /** Fenêtre incrémentale : 7 jours pour absorber les corrections tardives. */
  private static readonly WINDOW_DAYS = 7;

  constructor(private readonly rollupService: AnalyticsRollupService) {}

  @Cron('0 30 2 * * *', { name: 'analytics-rollup-nightly' })
  async rebuildNightly(): Promise<void> {
    if (!this.rollupService.isEnabled()) {
      return;
    }

    const to = new Date();
    to.setUTCHours(0, 0, 0, 0);
    const from = new Date(to.getTime() - AnalyticsRollupCronService.WINDOW_DAYS * 24 * 3600 * 1000);

    try {
      await this.rollupService.rebuild({
        from: from.toISOString(),
        to: to.toISOString(),
        dimensionTypes: [
          AnalyticsRollupDimensionType.ALL,
          AnalyticsRollupDimensionType.DEPARTMENT,
        ],
      });
    } catch (error) {
      this.logger.error(
        `Rollups nocturnes échoués : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  @Cron('0 30 3 * * 0', { name: 'analytics-refresh-materialized-views' })
  async refreshMaterializedViewsWeekly(): Promise<void> {
    if (!this.rollupService.isEnabled()) {
      return;
    }
    try {
      await this.rollupService.refreshMaterializedViews(true);
    } catch (error) {
      this.logger.error(
        `Rafraîchissement des vues matérialisées échoué : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
