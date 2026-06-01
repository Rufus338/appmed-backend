// src/subscription/tracking.service.ts
// Service de tracking maison pour les événements de souscription
// Dépendances: TypeORM, Logger
// Comment tester: Jest unitaires sur record() + intégration avec supertest

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionEvent } from './subscription-event.entity';
import { BusinessMetric, BusinessMetricEvent } from './business-metric.entity';

export interface TrackingPayload {
  userId: number;
  planType?: string;
  feature?: string;
  module?: string;
  screen?: string;
  percent?: number;
  quotaLimit?: number;
  usedCount?: number;
  daysRemaining?: number;
  structureName?: string;
  billingCycle?: string;
  source?: string;
  targetPlan?: string;
  [key: string]: any;
}

@Injectable()
export class TrackingService {
  private readonly logger = new Logger(TrackingService.name);

  constructor(
    @InjectRepository(SubscriptionEvent)
    private eventRepo: Repository<SubscriptionEvent>,
    @InjectRepository(BusinessMetric)
    private businessMetricRepo: Repository<BusinessMetric>,
  ) {}

  /**
   * Enregistrer un événement de tracking
   * @param eventName - Nom de l'événement (ex: subscription.paywall_view)
   * @param payload - Contexte de l'événement
   */
  async record(eventName: string, payload: TrackingPayload): Promise<void> {
    try {
      const event = this.eventRepo.create({
        userId: payload.userId,
        eventName,
        payload: payload,
        createdAt: new Date(),
      });

      await this.eventRepo.save(event);
      await this.recordDerivedBusinessMetric(eventName, payload);

      this.logger.log(
        `📊 Event tracked: ${eventName} for user ${payload.userId}`,
      );
    } catch (error) {
      this.logger.error(`Failed to track event ${eventName}:`, error);
      // Ne pas faire échouer le processus principal si le tracking échoue
    }
  }

  async recordBusinessMetric(
    event: BusinessMetricEvent,
    payload: TrackingPayload,
  ): Promise<void> {
    if (!Number.isFinite(payload?.userId)) {
      return;
    }

    try {
      const metric = this.businessMetricRepo.create({
        userId: payload.userId,
        event,
        metadata: payload,
      });

      await this.businessMetricRepo.save(metric);
    } catch (error) {
      this.logger.error(`Failed to save business metric ${event}:`, error);
    }
  }

  /**
   * Enregistrer un événement de limite atteinte
   */
  async recordLimitReached(
    userId: number,
    planType: string,
    limitType: string,
    percent: number,
    usedCount: number,
    quotaLimit: number,
  ): Promise<void> {
    await this.record('subscription.limit_reached', {
      userId,
      planType,
      feature: limitType,
      percent,
      usedCount,
      quotaLimit,
    });
  }

  /**
   * Enregistrer un événement de paywall affiché
   */
  async recordPaywallView(
    userId: number,
    planType: string,
    screen: string,
    feature: string,
  ): Promise<void> {
    await this.record('subscription.paywall_view', {
      userId,
      planType,
      screen,
      feature,
    });
  }

  /**
   * Enregistrer un clic sur upgrade
   */
  async recordUpgradeClick(
    userId: number,
    planType: string,
    targetPlan: string,
    screen: string,
  ): Promise<void> {
    await this.record('subscription.upgrade_clicked', {
      userId,
      planType,
      targetPlan,
      screen,
    });
  }

  /**
   * Enregistrer un accès bloqué au module Schedule
   */
  async recordScheduleAccessBlocked(
    userId: number,
    planType: string,
    screen: string,
  ): Promise<void> {
    await this.record('schedule.access_blocked', {
      userId,
      planType,
      screen,
      feature: 'schedule',
    });
  }

  /**
   * Enregistrer un quota IA atteint
   */
  async recordIaQuotaReached(
    userId: number,
    planType: string,
    usedCalls: number,
    quotaLimit: number,
  ): Promise<void> {
    await this.record('ia.quota_reached', {
      userId,
      planType,
      feature: 'ia',
      usedCount: usedCalls,
      quotaLimit,
    });
  }

  /**
   * Enregistrer le début d'un trial IA
   */
  async recordTrialStarted(
    userId: number,
    planType: string,
    feature: string,
  ): Promise<void> {
    await this.record('subscription.trial_started', {
      userId,
      planType,
      feature,
    });
  }

  /**
   * Enregistrer une conversion
   */
  async recordConversion(
    userId: number,
    fromPlan: string,
    toPlan: string,
    feature?: string,
  ): Promise<void> {
    await this.record('subscription.converted', {
      userId,
      planType: fromPlan,
      targetPlan: toPlan,
      feature,
    });
  }

  async recordWhatsAppClick(
    userId: number,
    payload: Omit<TrackingPayload, 'userId'> = {},
  ): Promise<void> {
    await this.record('subscription.whatsapp_click', {
      userId,
      ...payload,
    });
  }

  async recordSubscriptionExpired(
    userId: number,
    payload: Omit<TrackingPayload, 'userId'> = {},
  ): Promise<void> {
    await this.record('subscription.expired', {
      userId,
      ...payload,
    });
  }

  async recordSubscriptionRenewed(
    userId: number,
    payload: Omit<TrackingPayload, 'userId'> = {},
  ): Promise<void> {
    await this.record('subscription.renewed', {
      userId,
      ...payload,
    });
  }

  async recordModuleUsed(
    userId: number,
    payload: Omit<TrackingPayload, 'userId'> = {},
  ): Promise<void> {
    await this.record('subscription.module_used', {
      userId,
      ...payload,
    });
  }

  async recordPaymentSucceeded(
    userId: number,
    chargeId: string,
    amount: number,
  ): Promise<void> {
    await this.record('subscription.payment_succeeded', {
      userId,
      chargeId,
      amount,
    });
  }

  async recordPaymentFailed(
    userId: number,
    chargeId: string,
    errorMessage?: string,
  ): Promise<void> {
    await this.record('subscription.payment_failed', {
      userId,
      chargeId,
      errorMessage,
    });
  }

  async recordInvoicePaymentFailed(
    userId: number,
    invoiceId: string,
  ): Promise<void> {
    await this.record('subscription.invoice_payment_failed', {
      userId,
      invoiceId,
    });
  }

  async recordPharmacyAccessBlocked(
    userId: number,
    reason?: string,
  ): Promise<void> {
    await this.record('subscription.pharmacy_access_blocked', {
      userId,
      reason,
    });
  }

  async recordMessagingAccessBlocked(
    userId: number,
    reason?: string,
  ): Promise<void> {
    await this.record('subscription.messaging_access_blocked', {
      userId,
      reason,
    });
  }

  private async recordDerivedBusinessMetric(
    eventName: string,
    payload: TrackingPayload,
  ): Promise<void> {
    const metricEvent = this.mapToBusinessMetricEvent(eventName);

    if (!metricEvent) {
      return;
    }

    await this.recordBusinessMetric(metricEvent, payload);
  }

  private mapToBusinessMetricEvent(
    eventName: string,
  ): BusinessMetricEvent | null {
    switch (eventName) {
      case 'subscription.limit_reached':
      case 'ia.quota_reached':
      case BusinessMetricEvent.QUOTA_REACHED:
        return BusinessMetricEvent.QUOTA_REACHED;
      case 'subscription.whatsapp_click':
      case BusinessMetricEvent.WHATSAPP_CLICK:
        return BusinessMetricEvent.WHATSAPP_CLICK;
      case 'subscription.expired':
      case BusinessMetricEvent.SUBSCRIPTION_EXPIRED:
        return BusinessMetricEvent.SUBSCRIPTION_EXPIRED;
      case 'subscription.renewed':
      case 'subscription.converted':
      case BusinessMetricEvent.SUBSCRIPTION_RENEWED:
        return BusinessMetricEvent.SUBSCRIPTION_RENEWED;
      case 'subscription.module_used':
      case BusinessMetricEvent.MODULE_USED:
        return BusinessMetricEvent.MODULE_USED;
      case BusinessMetricEvent.EXPIRY_WARNING_7:
        return BusinessMetricEvent.EXPIRY_WARNING_7;
      case BusinessMetricEvent.EXPIRY_WARNING_3:
        return BusinessMetricEvent.EXPIRY_WARNING_3;
      case BusinessMetricEvent.EXPIRY_WARNING_1:
        return BusinessMetricEvent.EXPIRY_WARNING_1;
      default:
        return null;
    }
  }
}
