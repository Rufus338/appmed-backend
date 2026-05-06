// ✅ AMÉLIORATION: Service de rotation des secrets JWT avec sécurité renforcée
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

/**
 * Interface pour stocker les secrets JWT avec métadonnées
 */
interface JwtSecretMetadata {
  id: string; // Identifiant unique du secret
  secret: string;
  createdAt: Date;
  rotatedAt: Date;
  expiresAt: Date; // Date d'expiration (après période de grâce)
  isActive: boolean;
  isPrevious: boolean; // Indique si c'est l'ancien secret (en période de grâce)
  rotationReason?: 'SCHEDULED' | 'MANUAL' | 'EMERGENCY' | 'COMPROMISED';
}

/**
 * Configuration de rotation
 */
interface RotationConfig {
  rotationIntervalDays: number; // Intervalle de rotation (défaut: 30 jours)
  gracePeriodDays: number; // Période de grâce pour les anciens tokens (défaut: 7 jours)
  checkIntervalHours: number; // Fréquence de vérification (défaut: 24h)
  minSecretLength: number; // Longueur minimale du secret (défaut: 64 bytes)
  enableAutoRotation: boolean; // Activer la rotation automatique
}

@Injectable()
export class JwtRotationEnhancedService implements OnModuleInit {
  private readonly logger = new Logger(JwtRotationEnhancedService.name);
  private secrets: Map<string, JwtSecretMetadata> = new Map();
  private activeSecretId: string | null = null;
  private config: RotationConfig;

  constructor(
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {
    // Configuration par défaut
    this.config = {
      rotationIntervalDays: parseInt(
        this.configService.get<string>('JWT_ROTATION_INTERVAL_DAYS', '30'),
        10,
      ),
      gracePeriodDays: parseInt(
        this.configService.get<string>('JWT_GRACE_PERIOD_DAYS', '7'),
        10,
      ),
      checkIntervalHours: parseInt(
        this.configService.get<string>('JWT_CHECK_INTERVAL_HOURS', '24'),
        10,
      ),
      minSecretLength: 64,
      enableAutoRotation:
        this.configService.get<string>('JWT_AUTO_ROTATION', 'true') === 'true',
    };
  }

  onModuleInit() {
    const currentSecret = this.configService.get<string>('JWT_SECRET');
    if (!currentSecret) {
      const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
      if (nodeEnv === 'production') {
        throw new Error('JWT_SECRET must be configured in production');
      }
      this.logger.warn(
        '⚠️ JWT_SECRET non défini - utilisation d\'un secret de développement temporaire',
      );
      this.initializeWithDevSecret();
      return;
    }

    this.initializeWithSecret(currentSecret);
    this.logger.log('JWT Rotation Enhanced Service initialized');
    this.logger.log(
      `Configuration: Rotation tous les ${this.config.rotationIntervalDays} jours, période de grâce: ${this.config.gracePeriodDays} jours`,
    );
  }

  /**
   * Initialiser avec un secret de développement
   */
  private initializeWithDevSecret(): void {
    const devSecret = crypto.randomBytes(64).toString('hex');
    this.initializeWithSecret(devSecret);
  }

  /**
   * Initialiser avec un secret existant
   */
  private initializeWithSecret(secret: string): void {
    const now = new Date();
    const secretId = this.generateSecretId();
    const expiresAt = new Date(now);
    expiresAt.setDate(expiresAt.getDate() + this.config.gracePeriodDays);

    const metadata: JwtSecretMetadata = {
      id: secretId,
      secret,
      createdAt: now,
      rotatedAt: now,
      expiresAt,
      isActive: true,
      isPrevious: false,
      rotationReason: 'SCHEDULED',
    };

    this.secrets.set(secretId, metadata);
    this.activeSecretId = secretId;

    // ✅ L'audit de démarrage est utile, mais ne doit pas bloquer le bootstrap.
    void this.auditService
      .logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.SYSTEM,
        endpoint: 'system/jwt-rotation/init',
        httpMethod: 'SYSTEM',
        metadata: {
          description: 'Initialisation du service de rotation JWT',
          secretId,
          rotationIntervalDays: this.config.rotationIntervalDays,
          gracePeriodDays: this.config.gracePeriodDays,
        },
      })
      .catch((error) => {
        this.logger.warn(
          `Audit log skipped during JWT rotation startup: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }

  /**
   * Vérifier quotidiennement si une rotation est nécessaire
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async checkAndRotateIfNeeded(): Promise<void> {
    if (!this.config.enableAutoRotation) {
      return;
    }

    const shouldRotate = await this.shouldRotate();
    if (shouldRotate) {
      this.logger.log('Rotation automatique déclenchée');
      await this.rotateSecrets('SCHEDULED');
    } else {
      this.logger.debug('Aucune rotation nécessaire');
    }

    // Nettoyer les secrets expirés
    await this.cleanupExpiredSecrets();
  }

  /**
   * Vérifier si une rotation est nécessaire
   */
  private async shouldRotate(): Promise<boolean> {
    if (!this.activeSecretId) {
      return true;
    }

    const activeSecret = this.secrets.get(this.activeSecretId);
    if (!activeSecret) {
      return true;
    }

    const now = new Date();
    const daysSinceRotation = Math.floor(
      (now.getTime() - activeSecret.rotatedAt.getTime()) / (1000 * 60 * 60 * 24),
    );

    return daysSinceRotation >= this.config.rotationIntervalDays;
  }

  /**
   * Rotation des secrets
   */
  async rotateSecrets(
    reason: 'SCHEDULED' | 'MANUAL' | 'EMERGENCY' | 'COMPROMISED' = 'SCHEDULED',
  ): Promise<void> {
    this.logger.log(`Starting JWT secret rotation (reason: ${reason})...`);

    try {
      // Générer un nouveau secret
      const newSecret = this.generateSecureSecret();
      const now = new Date();
      const secretId = this.generateSecretId();
      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + this.config.gracePeriodDays);

      // Marquer l'ancien secret comme "previous"
      if (this.activeSecretId) {
        const previousSecret = this.secrets.get(this.activeSecretId);
        if (previousSecret) {
          previousSecret.isActive = false;
          previousSecret.isPrevious = true;
          previousSecret.expiresAt = expiresAt;
        }
      }

      // Créer le nouveau secret
      const newMetadata: JwtSecretMetadata = {
        id: secretId,
        secret: newSecret,
        createdAt: now,
        rotatedAt: now,
        expiresAt,
        isActive: true,
        isPrevious: false,
        rotationReason: reason,
      };

      this.secrets.set(secretId, newMetadata);
      this.activeSecretId = secretId;

      // Logger la rotation
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.SYSTEM,
        endpoint: 'system/jwt-rotation/rotate',
        httpMethod: 'SYSTEM',
        metadata: {
          description: `Rotation du secret JWT (${reason})`,
          secretId,
          previousSecretId: this.activeSecretId,
          reason,
          rotationIntervalDays: this.config.rotationIntervalDays,
        },
      });

      this.logger.log('✅ JWT secret rotated successfully');
      this.logger.warn(
        '⚠️ IMPORTANT: Update JWT_SECRET in environment variables or secrets manager',
      );

      // En production, notifier les administrateurs
      if (reason === 'EMERGENCY' || reason === 'COMPROMISED') {
        this.logger.error(
          `🚨 ROTATION D'URGENCE: Le secret a été roté pour raison: ${reason}`,
        );
        // TODO: Envoyer une notification (email, Slack, etc.)
      }
    } catch (error) {
      this.logger.error('❌ Failed to rotate JWT secrets', error);
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.SYSTEM,
        endpoint: 'system/jwt-rotation/rotate',
        httpMethod: 'SYSTEM',
        success: false,
        errorMessage: error instanceof Error ? error.message : String(error),
        metadata: {
          description: 'Échec de la rotation du secret JWT',
          error: error instanceof Error ? error.message : String(error),
          reason,
        },
      });
      throw error;
    }
  }

  /**
   * Rotation d'urgence (en cas de compromission)
   */
  async emergencyRotate(): Promise<void> {
    this.logger.warn('🚨 ROTATION D\'URGENCE déclenchée');
    await this.rotateSecrets('EMERGENCY');
  }

  /**
   * Rotation manuelle
   */
  async manualRotate(): Promise<void> {
    this.logger.log('Rotation manuelle déclenchée');
    await this.rotateSecrets('MANUAL');
  }

  /**
   * Obtenir le secret actif
   */
  getActiveSecret(): string {
    if (!this.activeSecretId) {
      throw new Error('No active secret available');
    }
    const activeSecret = this.secrets.get(this.activeSecretId);
    if (!activeSecret) {
      throw new Error('Active secret not found');
    }
    return activeSecret.secret;
  }

  /**
   * Obtenir tous les secrets valides (actif + précédents non expirés)
   */
  getAllValidSecrets(): string[] {
    const now = new Date();
    const validSecrets: string[] = [];

    for (const metadata of this.secrets.values()) {
      if (metadata.isActive) {
        validSecrets.push(metadata.secret);
      } else if (metadata.isPrevious && metadata.expiresAt > now) {
        // Inclure les anciens secrets encore dans la période de grâce
        validSecrets.push(metadata.secret);
      }
    }

    return validSecrets;
  }

  /**
   * Vérifier un token avec tous les secrets valides
   */
  async verifyWithRotation(
    token: string,
    verifyFn: (token: string, secret: string) => Promise<any>,
  ): Promise<any> {
    const validSecrets = this.getAllValidSecrets();
    let lastError: Error | null = null;

    for (const secret of validSecrets) {
      try {
        return await verifyFn(token, secret);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        continue;
      }
    }

    if (lastError) {
      throw lastError;
    }
    throw new Error('No valid secrets available');
  }

  /**
   * Nettoyer les secrets expirés
   */
  private async cleanupExpiredSecrets(): Promise<void> {
    const now = new Date();
    let cleanedCount = 0;

    for (const [id, metadata] of this.secrets.entries()) {
      if (!metadata.isActive && metadata.expiresAt <= now) {
        this.secrets.delete(id);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      this.logger.log(`Nettoyé ${cleanedCount} secret(s) expiré(s)`);
      await this.auditService.logAsync({
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.SYSTEM,
        endpoint: 'system/jwt-rotation/cleanup',
        httpMethod: 'SYSTEM',
        metadata: {
          description: 'Nettoyage des secrets JWT expirés',
          cleanedCount,
        },
      });
    }
  }

  /**
   * Générer un secret sécurisé
   */
  private generateSecureSecret(): string {
    return crypto.randomBytes(this.config.minSecretLength).toString('hex');
  }

  /**
   * Générer un ID unique pour un secret
   */
  private generateSecretId(): string {
    return `jwt-secret-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * Obtenir les statistiques de rotation
   */
  getRotationStats(): {
    activeSecretId: string | null;
    totalSecrets: number;
    activeSecrets: number;
    previousSecrets: number;
    nextRotationDate: Date | null;
  } {
    const activeSecret = this.activeSecretId
      ? this.secrets.get(this.activeSecretId)
      : null;

    let activeSecrets = 0;
    let previousSecrets = 0;

    for (const metadata of this.secrets.values()) {
      if (metadata.isActive) {
        activeSecrets++;
      } else if (metadata.isPrevious) {
        previousSecrets++;
      }
    }

    const nextRotationDate = activeSecret
      ? new Date(
          activeSecret.rotatedAt.getTime() +
            this.config.rotationIntervalDays * 24 * 60 * 60 * 1000,
        )
      : null;

    return {
      activeSecretId: this.activeSecretId,
      totalSecrets: this.secrets.size,
      activeSecrets,
      previousSecrets,
      nextRotationDate,
    };
  }
}

