import { ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SubscriptionIaQuota,
  IaQuotaType,
} from './subscription-ia-quota.entity';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { QuotaService } from '../quota/services/quota.service';
import { DeploymentService } from '../deployment/deployment.service';
import { EntitlementService } from '../deployment/entitlement/entitlement.service';
import {
  QuotaModuleType,
  QUOTA_REACHED_MESSAGE,
  SUBSCRIPTION_EXPIRED_MESSAGE,
} from '../quota/quota.types';
import { PlanType } from './subscription.entity';
import { resolvePlanType } from './subscription-plan.config';

@Injectable()
export class SubscriptionIaQuotaService {
  private readonly logger = new Logger(SubscriptionIaQuotaService.name);

  constructor(
    @InjectRepository(SubscriptionIaQuota)
    private readonly quotaRepo: Repository<SubscriptionIaQuota>,
    private readonly subscriptionService: SubscriptionService,
    private readonly trackingService: TrackingService,
    private readonly quotaService: QuotaService,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly entitlementService?: EntitlementService,
  ) {}

  async incrementAndCheck(
    userId: number,
    quotaType: IaQuotaType = 'consultation',
  ): Promise<SubscriptionIaQuota> {
    // ✅ ON_PREMISE: l'IA dépend du contrat IA (SaaS Subscription ≠ AI Contract).
    if (await this.isOnPremiseMode()) {
      const allowance = await this.entitlementService!.getAiAllowance(userId);
      if (!allowance.enabled) {
        await this.trackingService.recordIaQuotaReached(
          userId,
          'ON_PREMISE',
          0,
          allowance.includedRequests ?? -1,
        );
        throw new ForbiddenException(
          allowance.reason
            ? `Le service IA n'est pas actif: ${allowance.reason}.`
            : "Le service IA n'est pas actif sur cette installation.",
        );
      }

      return this.quotaRepo.create({
        userId,
        periodMonth: this.formatPeriod(new Date()),
        quotaType,
        usedCalls: 0,
        quotaLimit: allowance.includedRequests ?? -1,
      });
    }

    if (await this.subscriptionService.isQuotaExemptForLegacyUser(userId)) {
      return this.quotaRepo.create({
        userId,
        periodMonth: this.formatPeriod(new Date()),
        quotaType,
        usedCalls: 0,
        quotaLimit: -1,
      });
    }

    try {
      const module = this.mapQuotaType(quotaType);
      const result = await this.quotaService.incrementUsage(userId, module);

      // Synchronise l'ancien stockage pour compatibilité de lecture/tests
      let quotaRecord = await this.quotaRepo.findOne({
        where: {
          userId,
          periodMonth: result.periodMonth,
          quotaType,
        },
      });

      if (!quotaRecord) {
        quotaRecord = this.quotaRepo.create({
          userId,
          periodMonth: result.periodMonth,
          quotaType,
          usedCalls: result.used,
          quotaLimit: result.limit,
        });
      } else {
        quotaRecord.usedCalls = result.used;
        quotaRecord.quotaLimit = result.limit;
      }

      const saved = await this.quotaRepo.save(quotaRecord);

      if (saved.isApproachingLimit() && !saved.isQuotaExceeded()) {
        const subscription =
          await this.subscriptionService.getOrCreateDefaultSubscription(userId);

        await this.trackingService.recordLimitReached(
          userId,
          subscription.planType,
          'ia',
          saved.getUsagePercent(),
          saved.usedCalls,
          saved.quotaLimit,
        );
      }

      this.logger.log(
        `IA ${quotaType} usage user=${userId}: ${saved.usedCalls}/${saved.quotaLimit}`,
      );

      return saved;
    } catch (error) {
      if (error instanceof ForbiddenException) {
        const msg = String(error.message || '');
        if (msg.includes('SUBSCRIPTION_EXPIRED')) {
          throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
        }

        const subscription =
          await this.subscriptionService.getOrCreateDefaultSubscription(userId);
        const state = await this.quotaService.getQuotaState(
          userId,
          this.mapQuotaType(quotaType),
        );

        await this.trackingService.recordIaQuotaReached(
          userId,
          subscription.planType,
          state.used,
          state.limit,
        );

        throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
      }

      throw error;
    }
  }

  async canMakeIaCall(
    userId: number,
    quotaType: IaQuotaType = 'consultation',
  ): Promise<boolean> {
    if (await this.isOnPremiseMode()) {
      const allowance = await this.entitlementService!.getAiAllowance(userId);
      return allowance.enabled;
    }

    if (await this.subscriptionService.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }

    const state = await this.quotaService.getQuotaState(
      userId,
      this.mapQuotaType(quotaType),
    );

    return state.allowed;
  }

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
    if (await this.isOnPremiseMode()) {
      const allowance = await this.entitlementService!.getAiAllowance(userId);
      const limit = allowance.enabled
        ? (allowance.includedRequests ?? -1)
        : 0;
      return {
        quotaType,
        usedCalls: 0,
        quotaLimit: limit,
        remainingCalls: limit < 0 ? -1 : Math.max(0, limit),
        usagePercent: 0,
        isApproachingLimit: false,
        isQuotaExceeded: !allowance.enabled,
      };
    }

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

    const state = await this.quotaService.getQuotaState(
      userId,
      this.mapQuotaType(quotaType),
    );

    const usagePercent =
      state.limit === -1
        ? 0
        : Math.min(100, Math.round((state.used / state.limit) * 100));

    return {
      quotaType,
      usedCalls: state.used,
      quotaLimit: state.limit,
      remainingCalls: state.isUnlimited
        ? -1
        : Math.max(0, state.limit - state.used),
      usagePercent,
      isApproachingLimit: usagePercent >= 80,
      isQuotaExceeded: !state.isUnlimited && state.used >= state.limit,
    };
  }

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

  async resetQuota(
    userId: number,
    quotaType?: IaQuotaType,
    period?: string,
  ): Promise<void> {
    const periodMonth = period || this.formatPeriod(new Date());

    if (quotaType) {
      await this.quotaRepo.delete({ userId, periodMonth, quotaType });
      await this.quotaService.resetMonthlyQuota(userId, periodMonth);
    } else {
      await this.quotaRepo.delete({ userId, periodMonth });
      await this.quotaService.resetMonthlyQuota(userId, periodMonth);
    }

    this.logger.log(
      `IA quota reset for user ${userId} period ${periodMonth}${quotaType ? ` type=${quotaType}` : ''}`,
    );
  }

  getQuotaLimitForPlan(
    planType: PlanType,
    quotaType: IaQuotaType = 'consultation',
  ): number {
    const plan = resolvePlanType(planType);

    const consultationLimits: Record<PlanType, number> = {
      [PlanType.FREE]: 5,
      [PlanType.ESSENTIEL]: 20,
      [PlanType.STARTER]: 100,
      [PlanType.PROFESSIONAL]: 250,
      [PlanType.PRO_PLUS]: 500,
      [PlanType.ENTERPRISE]: -1,
    };

    const followupLimits: Record<PlanType, number> = {
      [PlanType.FREE]: 0,
      [PlanType.ESSENTIEL]: 0,
      [PlanType.STARTER]: 50,
      [PlanType.PROFESSIONAL]: 100,
      [PlanType.PRO_PLUS]: 500,
      [PlanType.ENTERPRISE]: -1,
    };

    return quotaType === 'followup'
      ? followupLimits[plan]
      : consultationLimits[plan];
  }

  private mapQuotaType(quotaType: IaQuotaType): QuotaModuleType {
    return quotaType === 'followup'
      ? QuotaModuleType.IA_FOLLOWUPS
      : QuotaModuleType.IA_CONSULTATIONS;
  }

  private async isOnPremiseMode(): Promise<boolean> {
    if (!this.deploymentService || !this.entitlementService) {
      return false;
    }
    return this.deploymentService.isOnPremise();
  }

  private formatPeriod(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${year}-${month}`;
  }
}
