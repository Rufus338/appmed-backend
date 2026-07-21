// src/subscription/guards/schedule.guard.ts
// Guard pour protéger l'accès au module Schedule selon le plan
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
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { SubscriptionStatus } from '../subscription.entity';
import { getPlanConfig } from '../subscription-plan.config';
import { User } from '../../user/user.entity';

export const REQUIRE_SCHEDULE_ACCESS_KEY = 'requireScheduleAccess';

/**
 * Décorateur pour marquer une route comme nécessitant l'accès au module Schedule
 */
export const RequireScheduleAccess = () => {
  const { SetMetadata } = require('@nestjs/common');
  return SetMetadata(REQUIRE_SCHEDULE_ACCESS_KEY, true);
};

@Injectable()
export class ScheduleGuard implements CanActivate {
  private readonly logger = new Logger(ScheduleGuard.name);

  constructor(
    private reflector: Reflector,
    private subscriptionService: SubscriptionService,
    private trackingService: TrackingService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requireScheduleAccess = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_SCHEDULE_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requireScheduleAccess) {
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
          `[ScheduleGuard] Impossible de résoudre userId depuis structureId: ${user.structureId}`,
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
          `[ScheduleGuard] Impossible de résoudre userId depuis membership.structureId: ${user.membership.structureId}`,
        );
      }
    }

    if (!userId) {
      this.logger.warn(
        `[ScheduleGuard] userId introuvable pour user sub=${user?.sub}, type=${user?.type}`,
      );
      throw new ForbiddenException('Utilisateur non authentifié');
    }
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    const planConfig = getPlanConfig(subscription.planType);
    const hasScheduleAccess =
      this.isSubscriptionActive(subscription.status) &&
      (subscription.hasScheduleAccess === true || planConfig.hasScheduleAccess === true);

    if (!hasScheduleAccess) {
      // Tracker l'accès bloqué
      await this.trackingService.recordScheduleAccessBlocked(
        userId,
        subscription.planType,
        this.getScreenFromRequest(request),
      );

      this.logger.warn(
        `Schedule access blocked for user ${userId} with plan ${subscription.planType}`,
      );

      throw new ForbiddenException(
        "Le module planning n'est pas inclus dans votre abonnement actuel. Activez un plan Professional ou supérieur pour y accéder.",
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
