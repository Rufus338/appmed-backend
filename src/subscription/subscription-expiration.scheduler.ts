import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SubscriptionService } from './subscription.service';

@Injectable()
export class SubscriptionExpirationScheduler {
  private readonly logger = new Logger(SubscriptionExpirationScheduler.name);

  constructor(private readonly subscriptionService: SubscriptionService) {}

  /**
   * Vérifie chaque heure les abonnements manuels expirés (>30 jours)
   * et les rétrograde automatiquement vers FREE.
   */
  @Cron('0 0 * * * *')
  async handleExpiredManualSubscriptions(): Promise<void> {
    try {
      const result = await this.subscriptionService.processExpiredManualSubscriptions();
      if (result.downgraded > 0) {
        this.logger.warn(
          `⏱️ ${result.downgraded} abonnement(s) expiré(s) rétrogradé(s) vers FREE (checkés=${result.checked}).`,
        );
      } else {
        this.logger.debug(
          `Vérification abonnements expirés terminée (checkés=${result.checked}, rétrogradés=0).`,
        );
      }
    } catch (error: any) {
      this.logger.error(
        `Erreur tâche expiration abonnements: ${error?.message || error}`,
      );
    }
  }
}
