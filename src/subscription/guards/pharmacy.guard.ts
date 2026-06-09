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
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { SubscriptionStatus } from '../subscription.entity';
import { getPlanConfig } from '../subscription-plan.config';

export const REQUIRE_PHARMACY_ACCESS_KEY = 'requirePharmacyAccess';

/**
 * Décorateur pour marquer une route comme nécessitant l'accès au module Pharmacy
 */
export const RequirePharmacyAccess = () => {
  const { SetMetadata } = require('@nestjs/common');
  return SetMetadata(REQUIRE_PHARMACY_ACCESS_KEY, true);
};

@Injectable()
export class PharmacyGuard implements CanActivate {
  private readonly logger = new Logger(PharmacyGuard.name);

  constructor(
    private reflector: Reflector,
    private subscriptionService: SubscriptionService,
    private trackingService: TrackingService,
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

    if (!user || !user.userId) {
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    const userId = user.userId;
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
