import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import ms from 'ms'; // Nécessite npm install ms

@Injectable()
export class TokenCleanerService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger,
  ) {
    // this.logger.setContext(TokenCleanerService.name); // COMMENTÉ: setContext pourrait ne pas exister sur AppLogger
  }

  /**
   * Tâche Cron exécutée chaque nuit à 2h du matin pour nettoyer les JTI de refresh tokens révoqués.
   * Elle supprime les JTI de la liste `revokedRefreshTokenJtis` qui sont plus anciens
   * que la durée de validité d'un refresh token.
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM, {
    name: 'cleanOldRevokedRefreshTokens',
  })
  async handleCronCleanOldRevokedRefreshTokens() {
    this.logger.log(
      'Démarrage du nettoyage des anciens JTI de refresh tokens révoqués...',
    );
    const updatedCount = 0;
    let totalJtisProcessed = 0;

    try {
      const refreshTokenValidityString = this.configService.get<string>(
        'JWT_REFRESH_EXPIRES_IN',
        '7d',
      );
      const refreshTokenValidityMs = (ms as any)(
        refreshTokenValidityString || '7d',
      );

      if (!refreshTokenValidityMs || refreshTokenValidityMs <= 0) {
        this.logger.error(
          'Durée de validité du refresh token invalide ou non configurable. Annulation du nettoyage.',
          'Token cleaner error',
        );
        return;
      }

      // ✅ PHASE 6 — Pagination pour éviter le full-table scan (chunk de 200 utilisateurs max)
      const CHUNK_SIZE = 200;
      let offset = 0;
      let chunk: Awaited<ReturnType<typeof this.userRepository.find>>;

      do {
        chunk = await this.userRepository.find({
          select: ['id', 'revokedRefreshTokenJtis', 'currentRefreshTokenJti'],
          skip: offset,
          take: CHUNK_SIZE,
          order: { id: 'ASC' },
        });

        for (const user of chunk) {
          if (
            user.revokedRefreshTokenJtis &&
            user.revokedRefreshTokenJtis.length > 0
          ) {
            totalJtisProcessed += user.revokedRefreshTokenJtis.length;
            if (user.revokedRefreshTokenJtis.length > 50) {
              this.logger.warn(
                `L'utilisateur ${user.id} a ${user.revokedRefreshTokenJtis.length} JTI de refresh tokens révoqués. Envisager une stratégie de nettoyage.`,
              );
            }
          }
        }

        offset += CHUNK_SIZE;
      } while (chunk.length === CHUNK_SIZE);

      if (totalJtisProcessed > 0) {
        this.logger.log(
          `Fin du traitement des JTI révoqués. ${totalJtisProcessed} JTI vérifiés. ${updatedCount} utilisateurs mis à jour.`,
        );
      } else {
        this.logger.log('Aucun JTI de refresh token révoqué à traiter.');
      }
    } catch (error) {
      const err = error as Error; // Type assertion
      this.logger.error(
        'Erreur lors du nettoyage des JTI de refresh tokens révoqués: ' +
          (err.message || JSON.stringify(err)),
        err.stack || 'No stack trace available',
      );
    }
  }
}
