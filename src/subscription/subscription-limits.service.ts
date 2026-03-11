// src/subscription/subscription-limits.service.ts
// Service pour vérifier les limites d'abonnement dans les modules métier
import { Injectable, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { SubscriptionService } from './subscription.service';

@Injectable()
export class SubscriptionLimitsService {
  private readonly logger = new Logger(SubscriptionLimitsService.name);

  constructor(
    private readonly subscriptionService: SubscriptionService,
  ) {}

  /**
   * Vérifier et appliquer la limite d'hospitalisations actives
   * @param userId - ID de la structure (tenant)
   * @param currentActiveCount - Nombre actuel d'hospitalisations actives
   * @throws ForbiddenException si limite atteinte
   */
  async checkHospitalizationLimit(userId: number, currentActiveCount: number): Promise<void> {
    await this.subscriptionService.checkLimits(userId, 'hospitalizations', currentActiveCount);
  }

  /**
   * Vérifier et appliquer la limite d'actes chirurgicaux mensuels
   * @param userId - ID de la structure (tenant)
   * @param currentMonthlyCount - Nombre d'actes chirurgicaux ce mois
   * @throws ForbiddenException si limite atteinte
   */
  async checkSurgeryLimit(userId: number, currentMonthlyCount: number): Promise<void> {
    await this.subscriptionService.checkLimits(userId, 'surgeries', currentMonthlyCount);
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
        'L\'analyse IA des suivis d\'hospitalisation nécessite un plan Professionnel ou Entreprise.',
      );
    }
  }

  /**
   * Récupérer les limites actuelles pour affichage
   * @param userId - ID de la structure (tenant)
   */
  async getLimitsInfo(userId: number) {
    const subscription = await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    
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
      },
    };
  }

  /**
   * Vérification générique avec message personnalisé
   */
  async checkLimit(
    userId: number,
    type: 'staff' | 'patients' | 'consultations' | 'hospitalizations' | 'surgeries',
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

