// src/subscription/guards/staff-messaging.guard.ts
// Guard pour protéger l'accès au module Staff Messaging selon le plan
// Dépendances: SubscriptionService, TrackingService, JWT
// Comment tester: Supertest avec différents plans + vérification des events trackés

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { SubscriptionStatus } from '../subscription.entity';
import { getPlanConfig } from '../subscription-plan.config';
import { User } from '../../user/user.entity';
import { DeploymentService } from '../../deployment/deployment.service';
import { EntitlementService } from '../../deployment/entitlement/entitlement.service';

export const REQUIRE_STAFF_MESSAGING_ACCESS_KEY = 'requireStaffMessagingAccess';

/**
 * Décorateur pour marquer une route comme nécessitant l'accès au module Staff Messaging
 */
export const RequireStaffMessagingAccess = () => {
  const { SetMetadata } = require('@nestjs/common');
  return SetMetadata(REQUIRE_STAFF_MESSAGING_ACCESS_KEY, true);
};

@Injectable()
export class StaffMessagingGuard implements CanActivate {
  private readonly logger = new Logger(StaffMessagingGuard.name);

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
    const requireMessagingAccess = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_STAFF_MESSAGING_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requireMessagingAccess) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Résoudre le userId de la structure (owner) de manière robuste
    let userId = user?.userId;

    // Fallback 1: via structureId (UUID → User.id)
    if (!userId && user?.structureId) {
      try {
        const owner = await this.userRepository.findOne({
          where: { publicId: user.structureId },
          select: ['id'],
        });
        userId = owner?.id;
      } catch {
        this.logger.warn(
          `[StaffMessagingGuard] Impossible de résoudre userId depuis structureId: ${user.structureId}`,
        );
      }
    }

    // Fallback 2: via membership.structureId
    if (!userId && user?.membership?.structureId) {
      try {
        const owner = await this.userRepository.findOne({
          where: { publicId: user.membership.structureId },
          select: ['id'],
        });
        userId = owner?.id;
      } catch {
        this.logger.warn(
          `[StaffMessagingGuard] Impossible de résoudre userId depuis membership.structureId: ${user.membership.structureId}`,
        );
      }
    }

    if (!userId) {
      this.logger.warn(
        `[StaffMessagingGuard] userId introuvable pour user sub=${user?.sub}, type=${user?.type}`,
      );
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    // ✅ ON_PREMISE: accès piloté par la licence, jamais par le plan SaaS.
    if (
      this.deploymentService &&
      this.entitlementService &&
      (await this.deploymentService.isOnPremise())
    ) {
      const canMessaging = await this.entitlementService.can(userId, 'messaging');
      if (canMessaging) {
        return true;
      }

      await this.trackingService.recordMessagingAccessBlocked(
        userId,
        'Licence on-premise sans module messagerie',
      );
      throw new ForbiddenException(
        "Le module messagerie sécurisée n'est pas inclus dans votre licence actuelle.",
      );
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    // Utiliser la config du plan comme fallback pour featureMessaging.
    // Les souscriptions créées avant l'ajout de cette colonne peuvent avoir false en base
    // alors que le plan devrait l'inclure.
    const planConfig = getPlanConfig(subscription.planType);
    const hasMessagingAccess =
      this.isSubscriptionActive(subscription.status) &&
      (subscription.featureMessaging === true || planConfig.featureMessaging === true);

    if (!hasMessagingAccess) {
      // Tracker l'accès bloqué
      await this.trackingService.recordMessagingAccessBlocked(
        userId,
        `Plan ${subscription.planType} does not include messaging access`,
      );

      this.logger.warn(
        `Staff Messaging access blocked for user ${userId} with plan ${subscription.planType}`,
      );

      throw new ForbiddenException(
        "Le module messagerie sécurisée n'est pas inclus dans votre abonnement actuel. Activez un plan Essentiel ou supérieur pour y accéder.",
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
