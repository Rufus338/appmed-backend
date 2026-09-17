// src/subscription/guards/pharmacy.guard.ts
// Guard pour protéger l'accès au module Pharmacy selon le plan
// Dépendances: SubscriptionService, TrackingService, JWT
// Comment tester: Supertest avec différents plans + vérification des events trackés

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { SubscriptionStatus } from '../subscription.entity';
import { getPlanConfig } from '../subscription-plan.config';
import { User } from '../../user/user.entity';
import { Optional } from '@nestjs/common';
import { DeploymentService } from '../../deployment/deployment.service';
import { EntitlementService } from '../../deployment/entitlement/entitlement.service';

export const REQUIRE_PHARMACY_ACCESS_KEY = 'requirePharmacyAccess';

/**
 * Décorateur pour marquer une route comme nécessitant l'accès au module Pharmacy
 * ✅ Utilise un import statique (pas de require() runtime fragile)
 */
export const RequirePharmacyAccess = () =>
  SetMetadata(REQUIRE_PHARMACY_ACCESS_KEY, true);

@Injectable()
export class PharmacyGuard implements CanActivate {
  private readonly logger = new Logger(PharmacyGuard.name);

  constructor(
    private reflector: Reflector,
    private subscriptionService: SubscriptionService,
    private trackingService: TrackingService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly entitlementService?: EntitlementService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirePharmacyAccess = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_PHARMACY_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirePharmacyAccess) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Résoudre le userId de la structure (owner) de manière robuste
    // ✅ Priorité 1: request.user.userId (défini par SecureAuthGuard depuis le JWT)
    let userId = user?.userId;

    // ✅ Fallback 1: request.userId top-level (défini par TenantIsolationGuard)
    if (!userId && typeof request.userId === 'number') {
      userId = request.userId;
      this.logger.debug(
        `[PharmacyGuard] userId résolu via request.userId (top-level): ${userId}`,
      );
    }

    // ✅ Fallback 2: request.tenantId (alias défini par TenantIsolationGuard)
    if (!userId && typeof request.tenantId === 'number') {
      userId = request.tenantId;
      this.logger.debug(
        `[PharmacyGuard] userId résolu via request.tenantId: ${userId}`,
      );
    }

    // Fallback 3: si userId pas directement disponible, essayer via structureId (UUID → User.id)
    if (!userId && user?.structureId) {
      try {
        const owner = await this.userRepository.findOne({
          where: { publicId: user.structureId },
          select: ['id'],
        });
        userId = owner?.id;
        if (userId) {
          this.logger.debug(
            `[PharmacyGuard] userId résolu via user.structureId (UUID lookup): ${userId}`,
          );
        }
      } catch {
        this.logger.warn(
          `[PharmacyGuard] Impossible de résoudre userId depuis structureId: ${user.structureId}`,
        );
      }
    }

    // Fallback 4: via membership.structureId (pour staff legacy sans userId direct)
    if (!userId && user?.membership?.structureId) {
      try {
        const owner = await this.userRepository.findOne({
          where: { publicId: user.membership.structureId },
          select: ['id'],
        });
        userId = owner?.id;
        if (userId) {
          this.logger.debug(
            `[PharmacyGuard] userId résolu via membership.structureId (UUID lookup): ${userId}`,
          );
        }
      } catch {
        this.logger.warn(
          `[PharmacyGuard] Impossible de résoudre userId depuis membership.structureId: ${user.membership.structureId}`,
        );
      }
    }

    if (!userId) {
      this.logger.warn(
        `[PharmacyGuard] userId introuvable - sub=${user?.sub}, type=${user?.type}, ` +
        `request.userId=${request.userId}, request.tenantId=${request.tenantId}`,
      );
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    // ✅ ON_PREMISE: accès piloté par la licence, jamais par le plan SaaS.
    if (
      this.deploymentService &&
      this.entitlementService &&
      (await this.deploymentService.isOnPremise())
    ) {
      const canPharmacy = await this.entitlementService.can(userId, 'pharmacy');
      if (canPharmacy) {
        return true;
      }

      await this.trackingService.recordPharmacyAccessBlocked(
        userId,
        'Licence on-premise sans module pharmacie',
      );
      throw new ForbiddenException(
        "Le module pharmacie n'est pas inclus dans votre licence actuelle.",
      );
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    const planConfig = getPlanConfig(subscription.planType);
    const hasPharmacyAccess =
      this.isSubscriptionActive(subscription.status) &&
      (subscription.featurePharmacy === true || planConfig.featurePharmacy === true);

    if (!hasPharmacyAccess) {
      // Tracker l'accès bloqué
      await this.trackingService.recordPharmacyAccessBlocked(
        userId,
        `Plan ${subscription.planType} does not include pharmacy access`,
      );

      this.logger.warn(
        `Pharmacy access blocked for user ${userId} with plan ${subscription.planType}`,
      );

      throw new ForbiddenException(
        "Le module pharmacie n'est pas inclus dans votre abonnement actuel. Activez un plan Starter ou supérieur pour y accéder.",
      );
    }

    return true;
  }

  private isSubscriptionActive(status?: SubscriptionStatus | string): boolean {
    return (
      status === SubscriptionStatus.ACTIVE ||
      status === SubscriptionStatus.TRIALING
    );
  }

  /**
   * Extraire le nom de l'écran depuis la requête
   */
  private getScreenFromRequest(request: any): string {
    const url = request.url || '';
    const method = (request.method || 'GET').toLowerCase();
    const path = url.split('?')[0];
    const segments = path.split('/').filter(Boolean);
    const filteredSegments = segments.filter(
      (segment: string) => !/^\d+$/.test(segment),
    );
    const normalizedPath = filteredSegments.join('_') || 'root';

    return `${method}_${normalizedPath}`;
  }
}
