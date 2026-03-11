// src/subscription/tracking.service.ts
// Service de tracking maison pour les événements de souscription
// Dépendances: TypeORM, Logger
// Comment tester: Jest unitaires sur record() + intégration avec supertest

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionEvent } from './subscription-event.entity';

export interface TrackingPayload {
  userId: number;
  planType?: string;
  feature?: string;
  screen?: string;
  percent?: number;
  quotaLimit?: number;
  usedCount?: number;
  [key: string]: any;
}

@Injectable()
export class TrackingService {
  private readonly logger = new Logger(TrackingService.name);

  constructor(
    @InjectRepository(SubscriptionEvent)
    private eventRepo: Repository<SubscriptionEvent>,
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
      
      this.logger.log(`📊 Event tracked: ${eventName} for user ${payload.userId}`);
    } catch (error) {
      this.logger.error(`Failed to track event ${eventName}:`, error);
      // Ne pas faire échouer le processus principal si le tracking échoue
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
}