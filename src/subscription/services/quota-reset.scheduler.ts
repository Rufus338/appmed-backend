// src/subscription/services/quota-reset.scheduler.ts
// Scheduler pour reset automatique des quotas mensuels
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { QuotaUsageService } from './quota-usage.service';
import { QuotaExtensionService } from './quota-extension.service';

@Injectable()
export class QuotaResetScheduler {
  private readonly logger = new Logger(QuotaResetScheduler.name);

  constructor(
    private readonly quotaUsageService: QuotaUsageService,
    private readonly quotaExtensionService: QuotaExtensionService,
  ) {}

  /**
   * Reset les quotas mensuels le 1er de chaque mois à 00h00 UTC+2
   * Cron: 0 22 * * * = 22h UTC (00h00 UTC+2 à Lubumbashi)
   */
  @Cron('0 22 0 * *') // 1er de chaque mois, 22h UTC
  async handleMonthlyQuotaReset(): Promise<void> {
    try {
      this.logger.log('Démarrage du reset mensuel des quotas...');
      await this.quotaUsageService.resetMonthlyQuotas();
      this.logger.log('Reset mensuel des quotas complété');
    } catch (error) {
      this.logger.error('Erreur lors du reset mensuel des quotas', error);
    }
  }

  /**
   * Désactiver les extensions expirées quotidiennement
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleExpiredExtensionsDeactivation(): Promise<void> {
    try {
      this.logger.debug('Vérification des extensions expirées...');
      const deactivatedCount = await this.quotaExtensionService.deactivateExpiredExtensions();
      if (deactivatedCount > 0) {
        this.logger.log(
          `${deactivatedCount} extensions expirées ont été désactivées`,
        );
      }
    } catch (error) {
      this.logger.error('Erreur lors de la vérification des extensions expirées', error);
    }
  }
}
