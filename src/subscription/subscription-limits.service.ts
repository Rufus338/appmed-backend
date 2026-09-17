// src/subscription/subscription-limits.service.ts
// Service pour vérifier les limites d'abonnement dans les modules métier
import { Injectable, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { SubscriptionStatus } from './subscription.entity';
import { DeploymentService } from '../deployment/deployment.service';
import { EntitlementService } from '../deployment/entitlement/entitlement.service';

@Injectable()
export class SubscriptionLimitsService {
  private readonly logger = new Logger(SubscriptionLimitsService.name);

  constructor(
    private readonly subscriptionService: SubscriptionService,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly entitlementService?: EntitlementService,
  ) {}

  /**
   * Vérifier et appliquer la limite d'hospitalisations actives
   * @param userId - ID de la structure (tenant)
   * @param currentActiveCount - Nombre actuel d'hospitalisations actives
   * @throws ForbiddenException si limite atteinte
   */
  async checkHospitalizationLimit(
    userId: number,
    currentActiveCount: number,
  ): Promise<void> {
    await this.subscriptionService.checkLimits(
      userId,
      'hospitalizations',
      currentActiveCount,
    );
  }

  /**
   * Vérifier et appliquer la limite d'actes chirurgicaux mensuels
   * @param userId - ID de la structure (tenant)
   * @param currentMonthlyCount - Nombre d'actes chirurgicaux ce mois
   * @throws ForbiddenException si limite atteinte
   */
  async checkSurgeryLimit(
    userId: number,
    currentMonthlyCount: number,
  ): Promise<void> {
    await this.subscriptionService.checkLimits(
      userId,
      'surgeries',
      currentMonthlyCount,
    );
  }

  /**
   * Vérifier si l'analyse IA est disponible pour les suivis d'hospitalisation
   * @param userId - ID de la structure (tenant)
   * @returns true si IA disponible, false sinon
   */
  async isIAAnalysisAvailable(userId: number): Promise<boolean> {
    return this.subscriptionService.canUseIAAnalysis(userId);
  }

  /**
   * Vérifier et lever une exception si l'IA n'est pas disponible
   * @param userId - ID de la structure (tenant)
   * @throws ForbiddenException si IA non disponible
   */
  async requireIAFeature(userId: number): Promise<void> {
    const hasIA = await this.isIAAnalysisAvailable(userId);
    if (!hasIA) {
      throw new ForbiddenException(
        "L'analyse IA des suivis d'hospitalisation nécessite un plan Professionnel ou Entreprise.",
      );
    }
  }

  /**
   * Vérifier et lever une exception si le module planning n'est pas accessible.
   * @param userId - ID de la structure (tenant)
   */
  async requireScheduleAccess(userId: number): Promise<void> {
    // ✅ ON_PREMISE: l'accès au planning provient de la licence, pas du plan SaaS.
    if (
      this.deploymentService &&
      this.entitlementService &&
      (await this.deploymentService.isOnPremise())
    ) {
      const writeAllowed =
        await this.entitlementService.isWriteAllowed(userId);
      if (!writeAllowed) {
        throw new ForbiddenException(
          "Votre licence n'autorise plus l'accès au module planning.",
        );
      }
      const canSchedule = await this.entitlementService.can(userId, 'schedule');
      if (!canSchedule) {
        throw new ForbiddenException(
          "Le module planning n'est pas inclus dans votre licence actuelle.",
        );
      }
      return;
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    const isActive =
      typeof subscription?.isActive === 'function'
        ? subscription.isActive()
        : subscription?.status === SubscriptionStatus.ACTIVE ||
          subscription?.status === SubscriptionStatus.TRIALING;

    if (!isActive) {
      throw new ForbiddenException(
        "Votre abonnement n'autorise plus l'accès au module planning.",
      );
    }

    if (!subscription?.hasScheduleAccess) {
      throw new ForbiddenException(
        "Le module planning n'est pas inclus dans votre abonnement actuel. Activez un plan Starter ou supérieur pour y accéder.",
      );
    }
  }

  /**
   * Récupérer les limites actuelles pour affichage
   * @param userId - ID de la structure (tenant)
   */
  async getLimitsInfo(userId: number) {
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    return {
      planType: subscription.planType,
      isActive: subscription.isActive(),
      limits: {
        staff: subscription.maxStaff,
        patients: subscription.maxPatients,
        consultations: subscription.maxMonthlyConsultations,
        hospitalizations: subscription.maxActiveHospitalizations,
        surgeries: subscription.maxMonthlySurgeries,
      },
      features: {
        hasIA: subscription.hasIAFeatures,
        hasAdvancedReports: subscription.hasAdvancedReports,
        hasMultiDepartment: subscription.hasMultiDepartment,
        hasApiAccess: subscription.hasApiAccess,
        hasScheduleAccess: subscription.hasScheduleAccess,
      },
    };
  }

  /**
   * Vérification générique avec message personnalisé
   */
  async checkLimit(
    userId: number,
    type:
      | 'staff'
      | 'patients'
      | 'consultations'
      | 'hospitalizations'
      | 'surgeries',
    currentCount: number,
    customMessage?: string,
  ): Promise<void> {
    try {
      await this.subscriptionService.checkLimits(userId, type, currentCount);
    } catch (error) {
      if (customMessage && error instanceof ForbiddenException) {
        throw new ForbiddenException(customMessage);
      }
      throw error;
    }
  }
}
