import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RedisInvitationStore } from './redis-invitation.store';

/**
 * 🧹 InvitationCleanupService - Nettoyage automatique
 *
 * OBJECTIFS:
 * - Supprimer invitations expirées (Redis TTL automatique)
 * - Logger cleanup pour audit
 * - Exécuté quotidiennement en arrière-plan
 *
 * TIMING:
 * - Chaque jour à 3h du matin (GMT): CronExpression.EVERY_DAY_AT_3AM
 * - Peut être personnalisé
 *
 * SÉCURITÉ:
 * - Soft delete seulement (audit trail)
 * - Pas d'impact sur performance (run en background)
 */
@Injectable()
export class InvitationCleanupService {
  private readonly logger = new Logger(InvitationCleanupService.name);

  constructor(private readonly redisStore: RedisInvitationStore) {}

  /**
   * CronJob: Nettoyer invitations expirées quotidiennement
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    name: 'cleanup-expired-invitations',
    timeZone: 'UTC',
  })
  async cleanupExpiredInvitations(): Promise<void> {
    this.logger.log('🌙 [CRON] Nettoyage invitations expirées démarré...');

    try {
      const count = await this.redisStore.cleanupExpired();
      this.logger.log(
        `✅ [CRON] Nettoyage complété: ${count} invitations expirées supprimées`,
      );
    } catch (error: unknown) {
      this.logger.error(
        `❌ [CRON] Erreur cleanup invitations: ${error instanceof Error ? error.message : String(error)}`,
      );
      // Ne pas throw - laisser cron continuer
    }
  }

  /**
   * Manuel trigger pour cleanup (utile pour tests/admin)
   */
  async manualCleanup(): Promise<{ redisCount: number }> {
    this.logger.log('🧹 Cleanup manuel démarré...');

    const redisCount = await this.redisStore.cleanupExpired();

    this.logger.log(`✅ Cleanup manuel complété: Redis=${redisCount}`);
    return { redisCount };
  }
}
