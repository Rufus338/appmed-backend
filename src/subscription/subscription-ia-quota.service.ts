// src/subscription/subscription-ia-quota.service.ts
// Service pour gérer les quotas mensuels d'appels IA
// Dépendances: TypeORM, SubscriptionService, TrackingService
// Comment tester: Jest unitaires sur increment() avec différents scénarios de quota

import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SubscriptionIaQuota,
  IaQuotaType,
} from './subscription-ia-quota.entity';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { PlanType } from './subscription.entity';

// Quotas IA consultation/mois par plan (plan PDF)
const IA_CONSULTATION_QUOTA_CONFIG: Record<PlanType, number> = {
  [PlanType.FREE]: 10,
  [PlanType.STARTER]: 100,
  [PlanType.PROFESSIONAL]: 300,
  [PlanType.ENTERPRISE]: -1,
};

// Quotas IA suivi hospitalisation/mois par plan (plan PDF)
const IA_FOLLOWUP_QUOTA_CONFIG: Record<PlanType, number> = {
  [PlanType.FREE]: 5,
  [PlanType.STARTER]: 50,
  [PlanType.PROFESSIONAL]: 150,
  [PlanType.ENTERPRISE]: -1,
};

function getQuotaConfig(quotaType: IaQuotaType): Record<PlanType, number> {
  return quotaType === 'followup'
    ? IA_FOLLOWUP_QUOTA_CONFIG
    : IA_CONSULTATION_QUOTA_CONFIG;
}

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
   * @param quotaType - Type de quota: 'consultation' | 'followup'
   * @throws ForbiddenException si quota dépassé
   */
  async incrementAndCheck(
    userId: number,
    quotaType: IaQuotaType = 'consultation',
  ): Promise<SubscriptionIaQuota> {
    if (await this.subscriptionService.isQuotaExemptForLegacyUser(userId)) {
      return this.quotaRepo.create({
        userId,
        periodMonth: this.formatPeriod(new Date()),
        quotaType,
        usedCalls: 0,
        quotaLimit: -1,
      });
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = getQuotaConfig(quotaType)[subscription.planType];

    // Récupérer ou créer l'enregistrement du quota pour ce mois
    let quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period, quotaType },
    });

    if (!quotaRecord) {
      quotaRecord = this.quotaRepo.create({
        userId,
        periodMonth: period,
        quotaType,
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

      const label =
        quotaType === 'followup'
          ? 'Quota IA suivi hospitalisation'
          : 'Quota IA consultation';
      throw new ForbiddenException(
        `[QUOTA_EXCEEDED:ia_${quotaType}] ${label} mensuel atteint : ${quotaRecord.usedCalls}/${quotaRecord.quotaLimit} appels utilisés ce mois. Passez à un plan supérieur pour continuer.`,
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
      `IA ${quotaType} call incremented for user ${userId}: ${savedRecord.usedCalls}/${savedRecord.quotaLimit} (${savedRecord.getUsagePercent()}%)`,
    );

    return savedRecord;
  }

  /**
   * Vérifier si un utilisateur peut faire un appel IA sans l'incrémenter
   */
  async canMakeIaCall(
    userId: number,
    quotaType: IaQuotaType = 'consultation',
  ): Promise<boolean> {
    if (await this.subscriptionService.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = getQuotaConfig(quotaType)[subscription.planType];

    if (quotaLimit === -1) return true;

    const quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period, quotaType },
    });

    if (!quotaRecord) return true;

    return !quotaRecord.isQuotaExceeded();
  }

  /**
   * Obtenir les informations de quota IA pour un utilisateur (par type)
   */
  async getQuotaInfo(
    userId: number,
    quotaType: IaQuotaType = 'consultation',
  ): Promise<{
    quotaType: IaQuotaType;
    usedCalls: number;
    quotaLimit: number;
    remainingCalls: number;
    usagePercent: number;
    isApproachingLimit: boolean;
    isQuotaExceeded: boolean;
  }> {
    if (await this.subscriptionService.isQuotaExemptForLegacyUser(userId)) {
      return {
        quotaType,
        usedCalls: 0,
        quotaLimit: -1,
        remainingCalls: -1,
        usagePercent: 0,
        isApproachingLimit: false,
        isQuotaExceeded: false,
      };
    }

    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    const period = this.formatPeriod(new Date());
    const quotaLimit = getQuotaConfig(quotaType)[subscription.planType];

    const quotaRecord = await this.quotaRepo.findOne({
      where: { userId, periodMonth: period, quotaType },
    });

    const usedCalls = quotaRecord?.usedCalls || 0;
    const remainingCalls =
      quotaLimit === -1 ? -1 : Math.max(0, quotaLimit - usedCalls);
    const usagePercent =
      quotaLimit === -1
        ? 0
        : Math.min(100, Math.round((usedCalls / quotaLimit) * 100));

    return {
      quotaType,
      usedCalls,
      quotaLimit,
      remainingCalls,
      usagePercent,
      isApproachingLimit: usagePercent >= 80,
      isQuotaExceeded: quotaLimit !== -1 && usedCalls >= quotaLimit,
    };
  }

  /**
   * Obtenir les infos de quota pour les deux types (consultation + followup)
   */
  async getAllQuotaInfo(userId: number): Promise<{
    consultation: Awaited<
      ReturnType<SubscriptionIaQuotaService['getQuotaInfo']>
    >;
    followup: Awaited<ReturnType<SubscriptionIaQuotaService['getQuotaInfo']>>;
  }> {
    const [consultation, followup] = await Promise.all([
      this.getQuotaInfo(userId, 'consultation'),
      this.getQuotaInfo(userId, 'followup'),
    ]);
    return { consultation, followup };
  }

  /**
   * Obtenir le quota limite pour un plan et un type donné
   */
  getQuotaLimitForPlan(
    planType: PlanType,
    quotaType: IaQuotaType = 'consultation',
  ): number {
    return getQuotaConfig(quotaType)[planType];
  }

  /**
   * Réinitialiser le quota pour un utilisateur (utile pour les tests)
   */
  async resetQuota(
    userId: number,
    quotaType?: IaQuotaType,
    period?: string,
  ): Promise<void> {
    const periodMonth = period || this.formatPeriod(new Date());

    if (quotaType) {
      await this.quotaRepo.delete({ userId, periodMonth, quotaType });
    } else {
      await this.quotaRepo.delete({ userId, periodMonth });
    }

    this.logger.log(
      `IA quota reset for user ${userId} period ${periodMonth}${quotaType ? ` type=${quotaType}` : ''}`,
    );
  }

  private formatPeriod(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${year}-${month}`;
  }
}
