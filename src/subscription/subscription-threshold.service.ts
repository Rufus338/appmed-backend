// src/subscription/subscription-threshold.service.ts
// Service pour calculer les seuils de quotas et déclencher les alertes
// Dépendances: SubscriptionService, TrackingService
// Comment tester: Jest unitaires sur getThreshold() avec différents pourcentages

import { Injectable, Logger } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';

export interface ThresholdResult {
  percent: number;
  blocked: boolean;
  warning: boolean;
  message: string;
}

@Injectable()
export class SubscriptionThresholdService {
  private readonly logger = new Logger(SubscriptionThresholdService.name);

  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly trackingService: TrackingService,
  ) {}

  /**
   * Calculer le seuil d'utilisation d'un quota
   * @param limit - Limite du plan (-1 pour illimité)
   * @param currentCount - Utilisation actuelle
   * @returns Informations sur le seuil
   */
  getThreshold(limit: number, currentCount: number): ThresholdResult {
    if (limit === -1) {
      return {
        percent: 0,
        blocked: false,
        warning: false,
        message: 'Illimité',
      };
    }

    const percent = Math.min(100, Math.round((currentCount / limit) * 100));
    const blocked = percent >= 100;
    const warning = percent >= 80;

    let message = '';
    if (blocked) {
      message = 'Limite atteinte';
    } else if (warning) {
      message = `À ${percent}% de la limite`;
    } else {
      message = `${currentCount}/${limit} utilisés`;
    }

    return {
      percent,
      blocked,
      warning,
      message,
    };
  }

  /**
   * Vérifier les seuils et déclencher les événements de tracking si nécessaire
   */
  async checkAndTrackThreshold(
    userId: number,
    limitType: 'staff' | 'patients' | 'consultations' | 'hospitalizations' | 'surgeries',
    currentCount: number,
    screen?: string,
  ): Promise<ThresholdResult> {
    const subscription = await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    
    let limit: number;
    switch (limitType) {
      case 'staff':
        limit = subscription.maxStaff;
        break;
      case 'patients':
        limit = subscription.maxPatients;
        break;
      case 'consultations':
        limit = subscription.maxMonthlyConsultations;
        break;
      case 'hospitalizations':
        limit = subscription.maxActiveHospitalizations;
        break;
      case 'surgeries':
        limit = subscription.maxMonthlySurgeries;
        break;
    }

    const threshold = this.getThreshold(limit, currentCount);

    // Tracker les événements si nécessaire
    if (threshold.warning || threshold.blocked) {
      await this.trackingService.recordLimitReached(
        userId,
        subscription.planType,
        limitType,
        threshold.percent,
        currentCount,
        limit,
      );

      if (threshold.blocked && screen) {
        await this.trackingService.recordPaywallView(
          userId,
          subscription.planType,
          screen,
          limitType,
        );
      }

      this.logger.warn(
        `Threshold reached: ${limitType} at ${threshold.percent}% for user ${userId} (plan: ${subscription.planType})`,
      );
    }

    return threshold;
  }

  /**
   * Obtenir les informations de seuil pour tous les quotas d'un utilisateur
   */
  async getAllThresholds(userId: number): Promise<{
    staff: ThresholdResult;
    patients: ThresholdResult;
    consultations: ThresholdResult;
    hospitalizations: ThresholdResult;
    surgeries: ThresholdResult;
  }> {
    const subscription = await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    // Pour cet exemple, on utilise des compteurs fictifs
    // Dans la vraie implémentation, il faudrait récupérer les vrais compteurs
    const currentCounts = {
      staff: 0, // À récupérer depuis la base
      patients: 0, // À récupérer depuis la base
      consultations: 0, // À récupérer depuis la base (mois courant)
      hospitalizations: 0, // À récupérer depuis la base (actives)
      surgeries: 0, // À récupérer depuis la base (mois courant)
    };

    return {
      staff: this.getThreshold(subscription.maxStaff, currentCounts.staff),
      patients: this.getThreshold(subscription.maxPatients, currentCounts.patients),
      consultations: this.getThreshold(subscription.maxMonthlyConsultations, currentCounts.consultations),
      hospitalizations: this.getThreshold(subscription.maxActiveHospitalizations, currentCounts.hospitalizations),
      surgeries: this.getThreshold(subscription.maxMonthlySurgeries, currentCounts.surgeries),
    };
  }
}