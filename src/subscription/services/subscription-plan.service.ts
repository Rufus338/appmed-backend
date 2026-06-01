// src/subscription/services/subscription-plan.service.ts
// Service pour gérer les plans d'abonnement
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionPlan, PlanName } from '../subscription-plan.entity';

const PLANS_SEED_DATA = [
  {
    name: PlanName.GRATUIT,
    displayName: 'Gratuit',
    priceUsd: 0,
    quotaStaff: 2,
    quotaPatients: 20,
    quotaConsultations: 30,
    quotaIaConsultation: 5,
    quotaHospitalizations: 0, // 0 = disabled
    quotaIaHospitalisation: 0,
    featurePharmacy: false,
    featureSchedule: false,
    featureMessaging: false,
    isEnterprise: false,
  },
  {
    name: PlanName.ESSENTIEL,
    displayName: 'Essentiel',
    priceUsd: 10,
    quotaStaff: 5,
    quotaPatients: 60,
    quotaConsultations: 80,
    quotaIaConsultation: 20,
    quotaHospitalizations: 0,
    quotaIaHospitalisation: 0,
    featurePharmacy: false,
    featureSchedule: false,
    featureMessaging: true,
    isEnterprise: false,
  },
  {
    name: PlanName.STARTER,
    displayName: 'Starter',
    priceUsd: 25,
    quotaStaff: 10,
    quotaPatients: 120,
    quotaConsultations: 200,
    quotaIaConsultation: 100,
    quotaHospitalizations: 100,
    quotaIaHospitalisation: 50,
    featurePharmacy: true,
    featureSchedule: false,
    featureMessaging: true,
    isEnterprise: false,
  },
  {
    name: PlanName.PRO,
    displayName: 'Pro',
    priceUsd: 45,
    quotaStaff: 50,
    quotaPatients: 300,
    quotaConsultations: 500,
    quotaIaConsultation: 250,
    quotaHospitalizations: 300,
    quotaIaHospitalisation: 100,
    featurePharmacy: true,
    featureSchedule: true,
    featureMessaging: true,
    isEnterprise: false,
  },
  {
    name: PlanName.PRO_PLUS,
    displayName: 'Pro Plus',
    priceUsd: 80,
    quotaStaff: 150,
    quotaPatients: 600,
    quotaConsultations: 1000,
    quotaIaConsultation: 500,
    quotaHospitalizations: 600,
    quotaIaHospitalisation: 500,
    featurePharmacy: true,
    featureSchedule: true,
    featureMessaging: true,
    isEnterprise: false,
  },
  {
    name: PlanName.ENTREPRISE,
    displayName: 'Entreprise',
    priceUsd: 0, // Sur devis
    quotaStaff: null, // Illimité
    quotaPatients: null,
    quotaConsultations: null,
    quotaIaConsultation: null,
    quotaHospitalizations: null,
    quotaIaHospitalisation: null,
    featurePharmacy: true,
    featureSchedule: true,
    featureMessaging: true,
    isEnterprise: true,
  },
];

@Injectable()
export class SubscriptionPlanService {
  private readonly logger = new Logger(SubscriptionPlanService.name);

  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
  ) {}

  /**
   * Initialiser les plans (appelé au startup)
   */
  async initializePlans(): Promise<void> {
    for (const planData of PLANS_SEED_DATA) {
      const existing = await this.planRepo.findOne({
        where: { name: planData.name },
      });

      if (!existing) {
        const plan = this.planRepo.create(planData);
        await this.planRepo.save(plan);
        this.logger.log(`Plan créé: ${planData.displayName}`);
      }
    }
  }

  /**
   * Obtenir tous les plans
   */
  async getAllPlans(): Promise<SubscriptionPlan[]> {
    return this.planRepo.find({
      order: { priceUsd: 'ASC' },
    });
  }

  /**
   * Obtenir un plan par nom
   */
  async getPlanByName(name: PlanName): Promise<SubscriptionPlan | null> {
    return this.planRepo.findOne({
      where: { name },
    });
  }

  /**
   * Obtenir un plan par ID
   */
  async getPlanById(id: number): Promise<SubscriptionPlan | null> {
    return this.planRepo.findOne({
      where: { id },
    });
  }

  /**
   * Obtenir le plan par défaut (Gratuit)
   */
  async getDefaultPlan(): Promise<SubscriptionPlan> {
    const plan = await this.planRepo.findOne({
      where: { name: PlanName.GRATUIT },
    });

    if (!plan) {
      throw new Error('Plan GRATUIT non trouvé. Exécutez initializePlans()');
    }

    return plan;
  }

  /**
   * Vérifier si un quota est atteint
   */
  isQuotaReached(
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
   * Obtenir le message d'erreur quota
   */
  getQuotaExceededMessage(quotaType: string): string {
    const typeLabel: Record<string, string> = {
      staff: 'Staff (comptes utilisateurs)',
      patients: 'Patients',
      consultations: 'Consultations',
      ia_consultation: 'Requêtes IA consultation',
      hospitalizations: 'Hospitalisations',
      ia_hospitalisation: 'Requêtes IA hospitalisation',
    };

    return `Quota ${typeLabel[quotaType] || quotaType} atteint pour ce mois. Passez au plan supérieur ou achetez des requêtes supplémentaires.`;
  }
}
