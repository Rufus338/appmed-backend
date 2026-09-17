// src/deployment/entitlement/cloud-entitlement.provider.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Subscription,
  SubscriptionStatus,
} from '../../subscription/subscription.entity';
import { getPlanConfig } from '../../subscription/subscription-plan.config';
import {
  AiAllowance,
  EntitlementFeatures,
  EntitlementModule,
  UNLIMITED,
} from './entitlement.types';

export const CLOUD_ENTITLEMENT_PROVIDER = 'CLOUD_ENTITLEMENT_PROVIDER';

export interface CloudEntitlementProvider {
  getFeatures(userId: number): Promise<EntitlementFeatures>;
  getLimits(
    userId: number,
  ): Promise<Record<EntitlementModule, number>>;
  getAiAllowance(userId: number): Promise<AiAllowance>;
  isWriteAllowed(userId: number): Promise<boolean>;
}

@Injectable()
export class PlanConfigCloudEntitlementProvider
  implements CloudEntitlementProvider
{
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
  ) {}

  private async resolveSubscription(
    userId: number,
  ): Promise<Subscription | null> {
    if (!Number.isFinite(userId) || userId <= 0) {
      return null;
    }
    return this.subscriptionRepo.findOne({ where: { userId } });
  }

  async getFeatures(userId: number): Promise<EntitlementFeatures> {
    const subscription = await this.resolveSubscription(userId);
    const config = getPlanConfig(subscription?.planType ?? 'free');

    return {
      patients: true,
      consultations: true,
      hospitalizations: true,
      pharmacy: config.featurePharmacy,
      messaging: config.featureMessaging,
      schedule: config.hasScheduleAccess,
      reports: config.hasAdvancedReports,
      ai: config.hasIAFeatures,
    };
  }

  async getLimits(
    userId: number,
  ): Promise<Record<EntitlementModule, number>> {
    const subscription = await this.resolveSubscription(userId);
    const config = getPlanConfig(subscription?.planType ?? 'free');

    return {
      [EntitlementModule.STAFF]: config.maxStaff,
      [EntitlementModule.PATIENTS]: config.maxPatients,
      [EntitlementModule.CONSULTATIONS]: config.maxMonthlyConsultations,
      [EntitlementModule.HOSPITALIZATIONS]: config.maxActiveHospitalizations,
      [EntitlementModule.SURGERIES]: config.maxMonthlySurgeries,
      [EntitlementModule.FOLLOWUPS]: config.maxMonthlyFollowups,
    };
  }

  async getAiAllowance(userId: number): Promise<AiAllowance> {
    const subscription = await this.resolveSubscription(userId);
    const config = getPlanConfig(subscription?.planType ?? 'free');
    const isActive =
      !subscription ||
      subscription.status === SubscriptionStatus.ACTIVE ||
      subscription.status === SubscriptionStatus.TRIALING;

    return {
      enabled: isActive && config.hasIAFeatures,
      includedRequests: config.maxMonthlyIaConsultations,
      monthlyBudgetUsd: null,
      overageAllowed: false,
      modules: ['IA_CONSULTATIONS', 'IA_FOLLOWUPS'],
      source: 'CLOUD_SUBSCRIPTION',
    };
  }

  async isWriteAllowed(userId: number): Promise<boolean> {
    const subscription = await this.resolveSubscription(userId);
    if (!subscription) {
      return true;
    }
    return (
      subscription.status === SubscriptionStatus.ACTIVE ||
      subscription.status === SubscriptionStatus.TRIALING
    );
  }
}

export { UNLIMITED };
