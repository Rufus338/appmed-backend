// src/subscription/services/quota-usage.service.ts
// Service pour tracker et valider l'utilisation mensuelle des quotas
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuotaUsage } from '../quota-usage.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';

@Injectable()
export class QuotaUsageService {
  private readonly logger = new Logger(QuotaUsageService.name);

  constructor(
    @InjectRepository(QuotaUsage)
    private readonly quotaUsageRepo: Repository<QuotaUsage>,
  ) {}

  /**
   * Obtenir ou créer l'enregistrement de quota usage pour le mois courant
   */
  async getOrCreateCurrentMonthUsage(
    userId: number,
    plan: SubscriptionPlan,
  ): Promise<QuotaUsage> {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    let usage = await this.quotaUsageRepo.findOne({
      where: { userId, month, year },
      relations: ['plan'],
    });

    if (!usage) {
      usage = this.quotaUsageRepo.create({
        userId,
        planId: plan.id,
        month,
        year,
        usedStaff: 0,
        usedPatients: 0,
        usedConsultations: 0,
        usedIaConsultation: 0,
        usedHospitalizations: 0,
        usedIaHospitalisation: 0,
      });

      await this.quotaUsageRepo.save(usage);
      this.logger.debug(
        `Nouvel enregistrement quota créé: user=${userId}, period=${year}-${String(month).padStart(2, '0')}`,
      );
    }

    return usage;
  }

  /**
   * Vérifier si un quota est atteint
   */
  isQuotaExceeded(
    plan: SubscriptionPlan,
    quotaType: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation',
    currentUsage: number,
  ): boolean {
    if (plan.isEnterprise) return false; // Pas de limite pour Entreprise

    const limit = plan.getQuotaValue(quotaType);
    if (limit === null) return false; // Illimité

    return currentUsage >= limit;
  }

  /**
   * Incrémenter l'utilisation d'un quota
   */
  async incrementQuotaUsage(
    userId: number,
    plan: SubscriptionPlan,
    quotaType: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation',
  ): Promise<void> {
    const usage = await this.getOrCreateCurrentMonthUsage(userId, plan);

    // Mapper les types de quota aux propriétés
    const propertyMap = {
      staff: 'usedStaff',
      patients: 'usedPatients',
      consultations: 'usedConsultations',
      ia_consultation: 'usedIaConsultation',
      hospitalizations: 'usedHospitalizations',
      ia_hospitalisation: 'usedIaHospitalisation',
    };

    const property = propertyMap[quotaType];
    if (property) {
      usage.incrementUsage(property as any);
      await this.quotaUsageRepo.save(usage);
    }
  }

  /**
   * Obtenir les statistiques d'utilisation du mois courant
   */
  async getCurrentMonthUsageStats(userId: number): Promise<{
    month: number;
    year: number;
    usedStaff: number;
    usedPatients: number;
    usedConsultations: number;
    usedIaConsultation: number;
    usedHospitalizations: number;
    usedIaHospitalisation: number;
  } | null> {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const usage = await this.quotaUsageRepo.findOne({
      where: { userId, month, year },
    });

    if (!usage) {
      return null;
    }

    return {
      month,
      year,
      usedStaff: usage.usedStaff,
      usedPatients: usage.usedPatients,
      usedConsultations: usage.usedConsultations,
      usedIaConsultation: usage.usedIaConsultation,
      usedHospitalizations: usage.usedHospitalizations,
      usedIaHospitalisation: usage.usedIaHospitalisation,
    };
  }

  /**
   * Obtenir le quota restant pour une catégorie
   */
  async getRemainingQuota(
    userId: number,
    plan: SubscriptionPlan,
    quotaType: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation',
  ): Promise<number> {
    const usage = await this.getOrCreateCurrentMonthUsage(userId, plan);
    const limit = plan.getQuotaValue(quotaType);

    if (plan.isEnterprise || limit === null) {
      return -1; // Illimité
    }

    const currentUsage = usage.getUsage(quotaType);
    return Math.max(0, limit - currentUsage);
  }

  /**
   * Obtenir le statut de tous les quotas pour l'UI
   */
  async getQuotaStatus(
    userId: number,
    plan: SubscriptionPlan,
  ): Promise<Array<{
    type: string;
    displayName: string;
    limit: number | null;
    used: number;
    remaining: number;
    percentage: number;
    status: 'ok' | 'warning' | 'exceeded';
  }>> {
    const usage = await this.getOrCreateCurrentMonthUsage(userId, plan);

    const quotaTypes = [
      { type: 'staff', displayName: 'Staff' },
      { type: 'patients', displayName: 'Patients' },
      { type: 'consultations', displayName: 'Consultations' },
      { type: 'ia_consultation', displayName: 'Requêtes IA consultation' },
      { type: 'hospitalizations', displayName: 'Hospitalisations' },
      { type: 'ia_hospitalisation', displayName: 'Requêtes IA hospitalisation' },
    ] as const;

    return quotaTypes
      .filter((q) => {
        // Masquer les features désactivées (false)
        if (q.type === 'ia_consultation' || q.type === 'ia_hospitalisation') {
          // IA features doivent être incluses si activées
          return true;
        }
        return true;
      })
      .map((q) => {
        const limit = plan.getQuotaValue(q.type as any);
        const used = usage.getUsage(q.type as any);

        // Masquer si limite est false
        if (limit === null && !plan.isEnterprise) {
          // Ne pas afficher si pas de quota (feature désactivée)
          return null;
        }

        const remaining = limit === null ? -1 : Math.max(0, limit - used);
        const percentage =
          limit === null ? 0 : Math.round((used / limit) * 100);

        let status: 'ok' | 'warning' | 'exceeded' = 'ok';
        if (percentage >= 100) {
          status = 'exceeded';
        } else if (percentage >= 80) {
          status = 'warning';
        }

        return {
          type: q.type,
          displayName: q.displayName,
          limit: limit === null ? -1 : limit,
          used,
          remaining,
          percentage,
          status,
        };
      })
      .filter((q) => q !== null);
  }

  /**
   * Valider qu'un quota n'est pas dépassé avant une action
   */
  async validateQuotaBeforeAction(
    userId: number,
    plan: SubscriptionPlan,
    quotaType: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation',
  ): Promise<{ allowed: boolean; message?: string }> {
    if (plan.isEnterprise) {
      return { allowed: true };
    }

    const usage = await this.getOrCreateCurrentMonthUsage(userId, plan);
    const limit = plan.getQuotaValue(quotaType);

    if (limit === null) {
      return { allowed: true }; // Illimité
    }

    const currentUsage = usage.getUsage(quotaType);
    if (currentUsage >= limit) {
      const typeLabel = {
        staff: 'Staff',
        patients: 'Patients',
        consultations: 'Consultations',
        ia_consultation: 'Requêtes IA consultation',
        hospitalizations: 'Hospitalisations',
        ia_hospitalisation: 'Requêtes IA hospitalisation',
      };

      return {
        allowed: false,
        message: `Quota ${typeLabel[quotaType]} atteint pour ce mois. Passez au plan supérieur ou achetez des requêtes supplémentaires.`,
      };
    }

    return { allowed: true };
  }

  /**
   * Reset tous les quotas au début du mois (cron job)
   * Exécuté le 1er de chaque mois à 00h00 UTC+2 (Lubumbashi)
   */
  async resetMonthlyQuotas(): Promise<number> {
    const previousMonth = new Date();
    previousMonth.setMonth(previousMonth.getMonth() - 1);

    const month = previousMonth.getMonth() + 1;
    const year = previousMonth.getFullYear();

    // Marquer les anciens enregistrements comme "archived" (optionnel)
    // Pour maintenant, on crée simplement de nouveaux enregistrements le mois suivant

    this.logger.log(`Quotas mensuels reset initié pour ${year}-${String(month).padStart(2, '0')}`);
    return 0;
  }
}
