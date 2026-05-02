// ✅ MOYENNE #9: Service de rotation des secrets JWT
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';
// Note: Nécessite ScheduleModule pour activer le @Cron

interface JwtSecretPair {
  active: string;
  previous?: string;
  rotatedAt: Date;
}

@Injectable()
export class JwtRotationService implements OnModuleInit {
  private readonly logger = new Logger(JwtRotationService.name);
  private secrets!: JwtSecretPair;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    // Initialiser avec le secret actuel
    const currentSecret = this.configService.get<string>('JWT_SECRET');
    if (!currentSecret) {
      // ✅ Fix: Ne pas bloquer le démarrage si JWT_SECRET n'est pas défini en développement
      const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
      if (nodeEnv === 'production') {
        throw new Error('JWT_SECRET must be configured in production');
      }
      // ✅ CRIT-02: Générer un secret aléatoire au lieu d'un fallback fixe prévisible
      // Ce secret change à chaque redémarrage (déconnexion des sessions en dev — comportement attendu)
      this.logger.warn('⚠️ JWT_SECRET non défini - secret aléatoire généré (les sessions expireront au redémarrage)');
      this.secrets = {
        active: crypto.randomBytes(64).toString('hex'),
        rotatedAt: new Date(),
      };
      return;
    }

    this.secrets = {
      active: currentSecret,
      rotatedAt: new Date(),
    };

    this.logger.log('JWT Rotation Service initialized');
  }

  /**
   * Obtenir le secret actif
   */
  getActiveSecret(): string {
    return this.secrets.active;
  }

  /**
   * Obtenir le secret précédent (pour transition)
   */
  getPreviousSecret(): string | undefined {
    return this.secrets.previous;
  }

  /**
   * Vérifier un token avec les deux secrets (actif et précédent)
   */
  async verifyWithRotation(token: string, verifyFn: (token: string, secret: string) => Promise<any>): Promise<any> {
    try {
      // Essayer avec le secret actif
      return await verifyFn(token, this.secrets.active);
    } catch (error) {
      // Si échec et qu'un secret précédent existe, essayer avec celui-ci
      if (this.secrets.previous) {
        try {
          return await verifyFn(token, this.secrets.previous);
        } catch (prevError) {
          throw error; // Lancer l'erreur du secret actif
        }
      }
      throw error;
    }
  }

  /**
   * Rotation automatique des secrets (tous les 30 jours)
   * ✅ MOYENNE #9: Rotation périodique pour sécurité
   * Note: Nécessite ScheduleModule.forRoot() dans le module parent
   */
  @Cron('0 0 1 * *') // Le 1er de chaque mois à minuit (syntaxe cron: minute hour day month dayOfWeek)
  async rotateSecrets() {
    this.logger.log('Starting JWT secret rotation...');

    try {
      // Générer un nouveau secret
      const newSecret = crypto.randomBytes(64).toString('hex');

      // Sauvegarder l'ancien secret pour transition
      this.secrets.previous = this.secrets.active;
      this.secrets.active = newSecret;
      this.secrets.rotatedAt = new Date();

      this.logger.log('JWT secret rotated successfully');
      this.logger.warn('⚠️ IMPORTANT: Update JWT_SECRET in environment variables');

      // Note: En production, il faudrait mettre à jour le secret dans le gestionnaire de secrets
      // (AWS Secrets Manager, HashiCorp Vault, etc.)
    } catch (error) {
      this.logger.error('Failed to rotate JWT secrets', error);
    }
  }

  /**
   * Rotation manuelle (pour tests ou urgences)
   */
  async manualRotate(): Promise<void> {
    await this.rotateSecrets();
  }
}
