// src/subscription/subscription-plan.entity.ts
// Entity pour définir les plans d'abonnement disponibles
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum PlanName {
  GRATUIT = 'gratuit',
  ESSENTIEL = 'essentiel',
  STARTER = 'starter',
  PRO = 'pro',
  PRO_PLUS = 'pro_plus',
  ENTREPRISE = 'entreprise',
}

@Entity('subscription_plan')
@Index('IDX_SUBSCRIPTION_PLAN_NAME', ['name'])
@Unique('UQ_SUBSCRIPTION_PLAN_NAME', ['name'])
export class SubscriptionPlan {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    type: 'varchar',
    length: 50,
    unique: true,
  })
  name!: PlanName;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'display_name',
  })
  displayName!: string; // "Gratuit", "Essentiel", etc.

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    name: 'price_usd',
  })
  priceUsd!: number; // Prix mensuel en USD

  // Quotas par plan
  @Column({
    type: 'int',
    nullable: true, // null = illimité
    name: 'quota_staff',
  })
  quotaStaff!: number | null; // Staff (comptes utilisateurs)

  @Column({
    type: 'int',
    nullable: true,
    name: 'quota_patients',
  })
  quotaPatients!: number | null; // Patients (nouveaux/mois)

  @Column({
    type: 'int',
    nullable: true,
    name: 'quota_consultations',
  })
  quotaConsultations!: number | null; // Consultations (nouvelles/mois)

  @Column({
    type: 'int',
    nullable: true,
    name: 'quota_ia_consultation',
  })
  quotaIaConsultation!: number | null; // Requêtes IA consultation/mois

  @Column({
    type: 'int',
    nullable: true,
    name: 'quota_hospitalizations',
  })
  quotaHospitalizations!: number | null; // Hospitalisations/mois

  @Column({
    type: 'int',
    nullable: true,
    name: 'quota_ia_hospitalisation',
  })
  quotaIaHospitalisation!: number | null; // Requêtes IA hospitalisation/mois

  // Features (true/false/null)
  @Column({
    type: 'boolean',
    default: false,
    name: 'feature_pharmacy',
  })
  featurePharmacy!: boolean; // Pharmacie

  @Column({
    type: 'boolean',
    default: false,
    name: 'feature_schedule',
  })
  featureSchedule!: boolean; // Programme (schedule)

  @Column({
    type: 'boolean',
    default: false,
    name: 'feature_messaging',
  })
  featureMessaging!: boolean; // Staff messaging

  @Column({
    type: 'boolean',
    default: false,
    name: 'is_enterprise',
  })
  isEnterprise!: boolean; // true = devis, pas de quota

  @CreateDateColumn({
    name: 'created_at',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
  })
  updatedAt!: Date;

  /**
   * Vérifier si une fonctionnalité est disponible sur ce plan
   */
  hasFeature(feature: 'pharmacy' | 'schedule' | 'messaging'): boolean {
    if (this.isEnterprise) return true;
    switch (feature) {
      case 'pharmacy':
        return this.featurePharmacy;
      case 'schedule':
        return this.featureSchedule;
      case 'messaging':
        return this.featureMessaging;
      default:
        return false;
    }
  }

  /**
   * Vérifier si un quota est illimité
   */
  isQuotaUnlimited(quota: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation'): boolean {
    if (this.isEnterprise) return true;
    const value = this.getQuotaValue(quota);
    return value === null;
  }

  /**
   * Obtenir la valeur d'un quota
   */
  getQuotaValue(quota: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation'): number | null {
    switch (quota) {
      case 'staff':
        return this.quotaStaff;
      case 'patients':
        return this.quotaPatients;
      case 'consultations':
        return this.quotaConsultations;
      case 'ia_consultation':
        return this.quotaIaConsultation;
      case 'hospitalizations':
        return this.quotaHospitalizations;
      case 'ia_hospitalisation':
        return this.quotaIaHospitalisation;
      default:
        return null;
    }
  }
}
