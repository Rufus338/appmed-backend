// 📁 src/offline/guards/subscription.guard.offline.ts
// Guard de vérification d'abonnement avec cache signé pour mode offline

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Request } from 'express';

import { ConnectionManagerService } from '../services/connection-manager.service';
import { TrustLevel } from '../enums/trust-level.enum';
import {
  SubscriptionStatus,
  Subscription,
} from '../../subscription/subscription.entity';
import { DatabaseRoutingService } from '../services/database-routing.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

/**
 * Interface pour le cache d'abonnement signé
 */
export interface SignedSubscriptionCache {
  /** ID utilisateur (structure) */
  userId: number;

  /** Données d'abonnement sérialisées */
  data: string;

  /** Signature HMAC */
  signature: string;

  /** Date d'expiration du cache */
  expiresAt: Date;

  /** Timestamp de mise en cache */
  cachedAt: number;
}

/**
 * Données d'abonnement dans le cache
 */
export interface SubscriptionCacheData {
  status: SubscriptionStatus;
  planType: string;
  expiresAt: number | null;
  maxStaff: number;
  maxPatients: number;
  maxMonthlyConsultations: number;
  maxActiveHospitalizations: number;
  maxMonthlySurgeries: number;
  hasIAFeatures: boolean;
  hasAdvancedReports: boolean;
  hasMultiDepartment: boolean;
  hasApiAccess: boolean;
  cachedAt: number;
}

// Cache en mémoire pour les abonnements (simuler SQLite pour l'instant)
const subscriptionCache = new Map<number, SignedSubscriptionCache>();

@Injectable()
export class SubscriptionGuardOffline implements CanActivate {
  private readonly logger = new Logger(SubscriptionGuardOffline.name);
  private readonly secret: string;
  private readonly MAX_OFFLINE_DURATION = 24 * 60 * 60 * 1000; // 24h

  constructor(
    private configService: ConfigService,
    private connectionManager: ConnectionManagerService,
    private databaseRouting: DatabaseRoutingService,
    @InjectRepository(Subscription)
    private subscriptionRepository: Repository<Subscription>,
  ) {
    this.secret =
      this.configService.get<string>('JWT_SECRET') ??
      (() => {
        throw new Error('JWT_SECRET is required');
      })();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as any).user;

    if (!user?.userId) {
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    const userId = user.userId;
    const isOnline = this.connectionManager.isConnected();
    const trustLevel = user.trustLevel as TrustLevel;

    // ✅ 1. Vérifier depuis le token JWT (prioritaire)
    if (user.subscriptionStatus && user.subscriptionExpiresAt) {
      const result = this.validateFromToken(user);
      if (!result.valid) {
        throw new ForbiddenException(result.message);
      }
      return true;
    }

    // ✅ 2. Mode ONLINE: Vérifier depuis la DB et mettre à jour le cache
    if (isOnline) {
      return await this.checkSubscriptionOnline(userId);
    }

    // ✅ 3. Mode OFFLINE: Vérifier depuis le cache signé
    return await this.checkSubscriptionOffline(userId, trustLevel);
  }

  /**
   * Valide l'abonnement depuis le token JWT
   */
  private validateFromToken(user: any): { valid: boolean; message?: string } {
    const now = Date.now();
    const expiresAt = user.subscriptionExpiresAt;

    // Vérifier l'expiration
    if (expiresAt && now > expiresAt) {
      return {
        valid: false,
        message:
          'Votre abonnement a expiré. Veuillez vous reconnecter pour renouveler.',
      };
    }

    // Vérifier le statut
    const validStatuses = [
      SubscriptionStatus.ACTIVE,
      SubscriptionStatus.TRIALING,
    ];
    if (!validStatuses.includes(user.subscriptionStatus)) {
      return {
        valid: false,
        message: "Votre abonnement n'est pas actif. Veuillez vous reconnecter.",
      };
    }

    return { valid: true };
  }

  /**
   * Vérifie l'abonnement en mode ONLINE (depuis la DB)
   */
  private async checkSubscriptionOnline(userId: number): Promise<boolean> {
    try {
      this.logger.debug(`Online subscription check for user ${userId}`);

      // Récupérer l'abonnement depuis la DB
      const subscription = await this.subscriptionRepository.findOne({
        where: { userId },
        order: { createdAt: 'DESC' },
      });

      if (!subscription) {
        this.logger.warn(`No subscription found for user ${userId}`);
        return false;
      }

      // Vérifier le statut
      const isValid =
        subscription.status === SubscriptionStatus.ACTIVE ||
        subscription.status === SubscriptionStatus.TRIALING;

      if (!isValid) {
        this.logger.warn(
          `Subscription for user ${userId} is not active: ${subscription.status}`,
        );
        return false;
      }

      // Vérifier la date d'expiration si elle existe (currentPeriodEnd)
      if (
        subscription.currentPeriodEnd &&
        new Date(subscription.currentPeriodEnd) < new Date()
      ) {
        this.logger.warn(`Subscription for user ${userId} has expired`);
        return false;
      }

      // Mettre à jour le cache après vérification DB
      const cacheData: SubscriptionCacheData = {
        status: subscription.status,
        planType: subscription.planType,
        expiresAt: subscription.currentPeriodEnd
          ? new Date(subscription.currentPeriodEnd).getTime()
          : null,
        maxStaff: subscription.maxStaff,
        maxPatients: subscription.maxPatients,
        maxMonthlyConsultations: subscription.maxMonthlyConsultations,
        maxActiveHospitalizations: subscription.maxActiveHospitalizations,
        maxMonthlySurgeries: subscription.maxMonthlySurgeries,
        hasIAFeatures: subscription.hasIAFeatures,
        hasAdvancedReports: subscription.hasAdvancedReports,
        hasMultiDepartment: subscription.hasMultiDepartment,
        hasApiAccess: subscription.hasApiAccess,
        cachedAt: Date.now(),
      };
      await this.updateSubscriptionCache(userId, cacheData);

      return true;
    } catch (error) {
      this.logger.error(
        `Error checking subscription online for user ${userId}:`,
        error,
      );
      // En cas d'erreur, on retourne false pour être sûr
      return false;
    }
  }

  /**
   * Vérifie l'abonnement en mode OFFLINE (depuis le cache signé)
   */
  private async checkSubscriptionOffline(
    userId: number,
    trustLevel: TrustLevel,
  ): Promise<boolean> {
    // ✅ 1. Récupérer le cache
    const cached = subscriptionCache.get(userId);

    if (!cached) {
      // Pas de cache disponible
      const offlineDuration = this.connectionManager.getOfflineDuration();

      // Grace period: autoriser jusqu'à 24h sans cache
      if (offlineDuration < this.MAX_OFFLINE_DURATION) {
        this.logger.warn(
          `No subscription cache for user ${userId}, allowing grace period`,
        );
        return true;
      }

      throw new ForbiddenException(
        'Mode offline trop long. Veuillez vous reconnecter pour vérifier votre abonnement.',
      );
    }

    // ✅ 2. Vérifier la signature HMAC
    const expectedSignature = this.calculateSignature(cached.data);
    if (!this.secureCompare(expectedSignature, cached.signature)) {
      this.logger.error(
        `⚠️ Signature invalide pour userId ${userId} - Tentative de manipulation détectée!`,
      );
      throw new ForbiddenException(
        "Données d'abonnement corrompues. Veuillez vous reconnecter.",
      );
    }

    // ✅ 3. Vérifier l'expiration du cache
    if (new Date() > cached.expiresAt) {
      throw new ForbiddenException(
        "Cache d'abonnement expiré. Veuillez vous reconnecter pour vérifier votre abonnement.",
      );
    }

    // ✅ 4. Parser et vérifier les données
    const subscriptionData: SubscriptionCacheData = JSON.parse(cached.data);
    const now = Date.now();

    // Vérifier l'expiration de l'abonnement
    if (subscriptionData.expiresAt && now > subscriptionData.expiresAt) {
      throw new ForbiddenException(
        'Votre abonnement a expiré. Veuillez vous reconnecter pour renouveler.',
      );
    }

    // Vérifier le statut
    const validStatuses = [
      SubscriptionStatus.ACTIVE,
      SubscriptionStatus.TRIALING,
    ];
    if (!validStatuses.includes(subscriptionData.status)) {
      throw new ForbiddenException(
        "Votre abonnement n'est pas actif. Veuillez vous reconnecter.",
      );
    }

    // ✅ 5. Vérifier la durée offline
    const offlineDuration = now - subscriptionData.cachedAt;
    if (offlineDuration > this.MAX_OFFLINE_DURATION) {
      throw new ForbiddenException(
        'Mode offline trop long. Veuillez vous reconnecter pour vérifier votre abonnement.',
      );
    }

    return true;
  }

  /**
   * Met à jour le cache d'abonnement (appelé après vérification online)
   */
  async updateSubscriptionCache(
    userId: number,
    subscription: SubscriptionCacheData,
  ): Promise<void> {
    const data = JSON.stringify({
      ...subscription,
      cachedAt: Date.now(),
    });

    const signature = this.calculateSignature(data);

    const cached: SignedSubscriptionCache = {
      userId,
      data,
      signature,
      expiresAt: new Date(Date.now() + this.MAX_OFFLINE_DURATION),
      cachedAt: Date.now(),
    };

    subscriptionCache.set(userId, cached);
    this.logger.debug(`Subscription cache updated for user ${userId}`);
  }

  /**
   * Invalide le cache d'abonnement
   */
  invalidateCache(userId: number): void {
    subscriptionCache.delete(userId);
    this.logger.debug(`Subscription cache invalidated for user ${userId}`);
  }

  /**
   * Calcule la signature HMAC
   */
  private calculateSignature(data: string): string {
    return crypto.createHmac('sha256', this.secret).update(data).digest('hex');
  }

  /**
   * Comparaison sécurisée (timing-safe)
   */
  private secureCompare(a: string, b: string): boolean {
    try {
      return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
    } catch {
      return false;
    }
  }

  /**
   * Récupère le cache pour un utilisateur (pour tests)
   */
  getCache(userId: number): SignedSubscriptionCache | undefined {
    return subscriptionCache.get(userId);
  }
}
