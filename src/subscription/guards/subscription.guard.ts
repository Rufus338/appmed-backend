// src/subscription/guards/subscription.guard.ts
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionService } from '../subscription.service';
import { PlanType, SubscriptionStatus, Subscription } from '../subscription.entity';

// Décorateurs pour les gardes d'abonnement
export const REQUIRE_SUBSCRIPTION_KEY = 'requireSubscription';
export const REQUIRE_PLAN_KEY = 'requirePlan';
export const REQUIRE_FEATURE_KEY = 'requireFeature';

export const RequireSubscription = () =>
  Reflect.metadata(REQUIRE_SUBSCRIPTION_KEY, true);

export const RequirePlan = (...plans: PlanType[]) =>
  Reflect.metadata(REQUIRE_PLAN_KEY, plans);

export const RequireFeature = (feature: 'ia' | 'reports' | 'departments' | 'api') =>
  Reflect.metadata(REQUIRE_FEATURE_KEY, feature);

type FeatureKey = 'hasIAFeatures' | 'hasAdvancedReports' | 'hasMultiDepartment' | 'hasApiAccess';

const featureMap: Record<string, FeatureKey> = {
  ia: 'hasIAFeatures',
  reports: 'hasAdvancedReports',
  departments: 'hasMultiDepartment',
  api: 'hasApiAccess',
};

@Injectable()
export class SubscriptionGuard implements CanActivate {
  private readonly logger = new Logger(SubscriptionGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.userId;

    if (!userId) {
      return true;
    }

    const requireSubscription = this.reflector.get<boolean>(
      REQUIRE_SUBSCRIPTION_KEY,
      context.getHandler(),
    );

    const requiredPlans = this.reflector.get<PlanType[]>(
      REQUIRE_PLAN_KEY,
      context.getHandler(),
    );

    const requiredFeature = this.reflector.get<string>(
      REQUIRE_FEATURE_KEY,
      context.getHandler(),
    );

    if (!requireSubscription && !requiredPlans && !requiredFeature) {
      return true;
    }

    const subscription = await this.subscriptionService.getSubscription(userId);

    if (requireSubscription || requiredPlans || requiredFeature) {
      if (!subscription) {
        throw new ForbiddenException(
          'Un abonnement actif est requis pour accéder à cette fonctionnalité',
        );
      }

      if (!subscription.isActive()) {
        throw new ForbiddenException(
          `Votre abonnement est ${subscription.status}. Veuillez renouveler votre abonnement.`,
        );
      }
    }

    if (requiredPlans && requiredPlans.length > 0) {
      if (!requiredPlans.includes(subscription!.planType)) {
        const planNames = requiredPlans.join(', ');
        throw new ForbiddenException(
          `Cette fonctionnalité nécessite un plan ${planNames}. Votre plan actuel: ${subscription!.planType}`,
        );
      }
    }

    if (requiredFeature) {
      const featureKey = featureMap[requiredFeature];
      if (featureKey && !subscription![featureKey]) {
        throw new ForbiddenException(
          `Votre plan ne permet pas d'accéder à cette fonctionnalité. Passez à un plan supérieur.`,
        );
      }
    }

    request.subscription = subscription;

    return true;
  }
}

@Injectable()
export class SubscriptionLimitGuard implements CanActivate {
  private readonly logger = new Logger(SubscriptionLimitGuard.name);

  constructor(private readonly subscriptionService: SubscriptionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.userId;

    if (!userId) {
      return true;
    }

    const subscription = await this.subscriptionService.getSubscription(userId);

    if (!subscription || !subscription.isActive()) {
      throw new ForbiddenException('Abonnement inactif ou expiré');
    }

    request.subscriptionLimits = {
      maxStaff: subscription.maxStaff,
      maxPatients: subscription.maxPatients,
      maxMonthlyConsultations: subscription.maxMonthlyConsultations,
    };

    return true;
  }
}
