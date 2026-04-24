import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { QuotaService } from './services/quota.service';

@Injectable()
export class QuotaResetScheduler {
  private readonly logger = new Logger(QuotaResetScheduler.name);

  constructor(private readonly quotaService: QuotaService) {}

  @Cron('0 2 1 * *', { name: 'quota-monthly-cleanup' })
  async handleMonthlyCleanup(): Promise<void> {
    try {
      const cleaned = await this.quotaService.cleanupOldQuotaUsage(6);
      this.logger.log(
        `Nettoyage quota mensuel terminé. Lignes supprimées=${cleaned}`,
      );
    } catch (error) {
      this.logger.error(
        'Erreur nettoyage quota mensuel',
        (error as any)?.stack || error,
      );
    }
  }
}
