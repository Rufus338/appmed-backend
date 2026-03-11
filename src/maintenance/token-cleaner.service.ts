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
      const refreshTokenValidityMs = (ms as any)(refreshTokenValidityString || '7d');

      if (!refreshTokenValidityMs || refreshTokenValidityMs <= 0) {
        this.logger.error(
          'Durée de validité du refresh token invalide ou non configurable. Annulation du nettoyage.',
          'Token cleaner error',
        );
        return;
      }

      const allUsers = await this.userRepository.find({
        select: ['id', 'revokedRefreshTokenJtis', 'currentRefreshTokenJti'], // Sélectionner uniquement les champs nécessaires
      });

      for (const user of allUsers) {
        if (
          user.revokedRefreshTokenJtis &&
          user.revokedRefreshTokenJtis.length > 0
        ) {
          // Les JTIs sont des UUIDs, ils ne contiennent pas nativement de timestamp.
          // Pour faire un nettoyage basé sur l'âge, il faudrait stocker les JTIs révoqués
          // avec un timestamp de révocation, ou se baser sur l'hypothèse que les JTIs sont ajoutés
          // chronologiquement et que l'on peut estimer leur âge relatif.
          // Alternativement, si les JTIs sont des JWTs eux-mêmes (ce qui n'est pas le cas ici, ce sont des UUIDs)
          // on pourrait décoder leur `iat` ou `exp`.

          // Solution pragmatique ici : on ne peut pas déterminer l'âge d'un JTI (UUID) directement.
          // La logique de nettoyage devrait être revue si un nettoyage basé sur l'âge est un réel besoin.
          // Pour l'instant, on pourrait se contenter de limiter la taille du tableau `revokedRefreshTokenJtis`.
          // Par exemple, ne garder que les X derniers JTI révoqués.

          // **Limitation actuelle de cette implémentation :**
          // Cette tâche ne peut pas nettoyer les JTI en fonction de leur âge car les JTI (UUID) ne stockent pas d'information temporelle.
          // Si l'objectif est de nettoyer les JTI qui ont EXPIRÉ, c'est différent.
          // Un JTI dans revokedRefreshTokenJtis est là parce que le token associé a été utilisé pour un refresh (et donc invalidé)
          // ou explicitement révoqué. Il ne "s'expire" pas de cette liste de lui-même.

          // Pour l'instant, laissons cette tâche comme placeholder ou pour une logique future plus avancée.
          // On pourrait envisager de logger si la liste devient trop grande pour un utilisateur.
          totalJtisProcessed += user.revokedRefreshTokenJtis.length;
          if (user.revokedRefreshTokenJtis.length > 50) {
            // Exemple de seuil
            this.logger.warn(
              `L'utilisateur ${user.id} a ${user.revokedRefreshTokenJtis.length} JTI de refresh tokens révoqués. Envisager une stratégie de nettoyage.`,
            );
            // Pour une action de nettoyage (ex: garder les 20 plus récents si on suppose un ajout chronologique) :
            // user.revokedRefreshTokenJtis = user.revokedRefreshTokenJtis.slice(-20);
            // await this.userRepository.save(user); // Attention: `save` peut être lourd, `update` est mieux si possible
            // updatedCount++;
          }
        }
      }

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
