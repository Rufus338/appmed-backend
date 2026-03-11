// src/subscription/subscription-ia-quota.service.ts
// Service pour gérer les quotas mensuels d'appels IA
// Dépendances: TypeORM, SubscriptionService, TrackingService
// Comment tester: Jest unitaires sur increment() avec différents scénarios de quota

import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionIaQuota } from './subscription-ia-quota.entity';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { PlanType } from './subscription.entity';

// Configuration des quotas IA par plan
const IA_QUOTA_CONFIG: Record<PlanType, number> = {
  [PlanType.FREE]: 10,
  [PlanType.STARTER]: 50,
  [PlanType.PROFESSIONAL]: 200,
  [PlanType.ENTERPRISE]: -1, // Illimité
};

@Injectable()
export class SubscriptionIaQuotaService {
  private readonly logger = new Logger(SubscriptionIaQuotaService.name);

  constructor(
    @InjectRepository(SubscriptionIaQuota)
    private quotaRepo: Repository<SubscriptionIaQuota>,
    private readonly subscriptionService: SubscriptionService,
    private readonly trackingService: TrackingService,
  ) {}

  /**
   * Incrémenter le compteur d'appels IA et vérifier les limites
   * @param userId - ID de la structure
   * @throws ForbiddenException si quota dépassé
   */
  async incrementAndCheck(userId: number): Promise<SubscriptionIaQuota> {
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = IA_QUOTA_CONFIG[subscription.planType];

    // Récupérer ou créer l'enregistrement du quota pour ce mois
    let quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period },
    });

    if (!quotaRecord) {
      quotaRecord = this.quotaRepo.create({
        userId,
        periodMonth: period,
        usedCalls: 0,
        quotaLimit,
      });
    } else {
      // Mettre à jour la limite si le plan a changé
      quotaRecord.quotaLimit = quotaLimit;
    }

    // Vérifier si le quota est déjà dépassé
    if (quotaRecord.isQuotaExceeded()) {
      await this.trackingService.recordIaQuotaReached(
        userId,
        subscription.planType,
        quotaRecord.usedCalls,
        quotaRecord.quotaLimit,
      );

      this.logger.warn(
        `IA quota exceeded for user ${userId}: ${quotaRecord.usedCalls}/${quotaRecord.quotaLimit}`,
      );

      throw new ForbiddenException(
        `Quota IA mensuel atteint (${quotaRecord.usedCalls}/${quotaRecord.quotaLimit}). Passez à un plan supérieur pour continuer.`,
      );
    }

    // Incrémenter le compteur
    quotaRecord.usedCalls += 1;

    // Sauvegarder
    const savedRecord = await this.quotaRepo.save(quotaRecord);

    // Tracker si on approche de la limite
    if (savedRecord.isApproachingLimit() && !savedRecord.isQuotaExceeded()) {
      await this.trackingService.recordLimitReached(
        userId,
        subscription.planType,
        'ia',
        savedRecord.getUsagePercent(),
        savedRecord.usedCalls,
        savedRecord.quotaLimit,
      );
    }

    this.logger.log(
      `IA call incremented for user ${userId}: ${savedRecord.usedCalls}/${savedRecord.quotaLimit} (${savedRecord.getUsagePercent()}%)`,
    );

    return savedRecord;
  }

  /**
   * Vérifier si un utilisateur peut faire un appel IA sans l'incrémenter
   */
  async canMakeIaCall(userId: number): Promise<boolean> {
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = IA_QUOTA_CONFIG[subscription.planType];

    if (quotaLimit === -1) return true;

    const quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period },
    });

    if (!quotaRecord) return true;

    return !quotaRecord.isQuotaExceeded();
  }

  /**
   * Obtenir les informations de quota IA pour un utilisateur
   */
  async getQuotaInfo(userId: number): Promise<{
    usedCalls: number;
    quotaLimit: number;
    remainingCalls: number;
    usagePercent: number;
    isApproachingLimit: boolean;
    isQuotaExceeded: boolean;
  }> {
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = IA_QUOTA_CONFIG[subscription.planType];

    const quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period },
    });

    const usedCalls = quotaRecord?.usedCalls || 0;
    const remainingCalls =
      quotaLimit === -1 ? -1 : Math.max(0, quotaLimit - usedCalls);
    const usagePercent =
      quotaLimit === -1
        ? 0
        : Math.min(100, Math.round((usedCalls / quotaLimit) * 100));

    return {
      usedCalls,
      quotaLimit,
      remainingCalls,
      usagePercent,
      isApproachingLimit: usagePercent >= 80,
      isQuotaExceeded: quotaLimit !== -1 && usedCalls >= quotaLimit,
    };
  }

  /**
   * Obtenir le quota limite pour un plan donné
   */
  getQuotaLimitForPlan(planType: PlanType): number {
    return IA_QUOTA_CONFIG[planType];
  }

  /**
   * Réinitialiser le quota pour un utilisateur (utile pour les tests)
   */
  async resetQuota(userId: number, period?: string): Promise<void> {
    const periodMonth = period || this.formatPeriod(new Date());

    await this.quotaRepo.delete({
      userId,
      periodMonth,
    });

    this.logger.log(`IA quota reset for user ${userId} period ${periodMonth}`);
  }

  private formatPeriod(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${year}-${month}`;
  }
}
