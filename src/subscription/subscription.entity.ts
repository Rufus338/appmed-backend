// src/subscription/subscription.entity.ts
// Abonnement SaaS mensuel pour les structures de santé
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../user/user.entity';
import { SubscriptionPlan } from './subscription-plan.entity';

export enum SubscriptionPaymentProvider {
  MANUAL = 'manual',
  STRIPE = 'stripe',
  FLUTTERWAVE = 'flutterwave',
  PAYPAL = 'paypal',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  CANCELED = 'canceled',
  PAST_DUE = 'past_due',
  UNPAID = 'unpaid',
  TRIALING = 'trialing',
  EXPIRED = 'expired',
  INCOMPLETE = 'incomplete',
  INCOMPLETE_EXPIRED = 'incomplete_expired',
}

export enum PlanType {
  FREE = 'free',
  ESSENTIEL = 'essentiel',
  STARTER = 'starter',
  PROFESSIONAL = 'professional',
  PRO_PLUS = 'pro_plus',
  ENTERPRISE = 'enterprise',
}

export enum SubscriptionBillingCycle {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export interface SubscriptionModulesEnabled {
  patients: boolean;
  consultations: boolean;
  hospitalizations: boolean;
  ia_consultations: boolean;
  ia_hospitalizations: boolean;
}

export const DEFAULT_SUBSCRIPTION_MODULES_ENABLED: SubscriptionModulesEnabled =
  Object.freeze({
    patients: true,
    consultations: true,
    hospitalizations: true,
    ia_consultations: true,
    ia_hospitalizations: true,
  });

export function getDefaultSubscriptionModulesEnabled(): SubscriptionModulesEnabled {
  return { ...DEFAULT_SUBSCRIPTION_MODULES_ENABLED };
}

export function normalizeSubscriptionModulesEnabled(
  value?: Partial<SubscriptionModulesEnabled> | null,
): SubscriptionModulesEnabled {
  return {
    ...DEFAULT_SUBSCRIPTION_MODULES_ENABLED,
    ...(value || {}),
  };
}

@Entity('subscription')
@Index('IDX_SUBSCRIPTION_STRIPE_ID', ['stripeSubscriptionId'])
@Index('IDX_SUBSCRIPTION_STATUS', ['status'])
@Index('IDX_SUBSCRIPTION_USER', ['userId'])
export class Subscription {
  @PrimaryGeneratedColumn()
  id!: number;

  // Relation avec la structure de santé (tenant)
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  // Provider de paiement utilisé
  @Column({
    name: 'payment_provider',
    type: 'varchar',
    length: 20,
    nullable: true,
    default: SubscriptionPaymentProvider.MANUAL,
  })
  paymentProvider?: SubscriptionPaymentProvider;

  // Identifiants Stripe (rétrocompatibilité)
  @Column({
    name: 'stripe_customer_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  stripeCustomerId?: string;

  @Column({
    name: 'stripe_subscription_id',
    type: 'varchar',
    length: 255,
    nullable: true,
    unique: true,
  })
  stripeSubscriptionId?: string;

  @Column({
    name: 'stripe_price_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  stripePriceId?: string;

  // Identifiants génériques (pour tous les providers)
  @Column({
    name: 'external_customer_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  externalCustomerId?: string;

  @Column({
    name: 'external_subscription_id',
    type: 'varchar',
    length: 255,
    nullable: true,
    unique: true,
  })
  externalSubscriptionId?: string;

  @Column({
    name: 'external_price_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  externalPriceId?: string;

  // Informations du plan
  @Column({
    type: 'varchar',
    length: 20,
    default: PlanType.FREE,
  })
  planType!: PlanType;

  @Column({
    name: 'billing_cycle',
    type: 'varchar',
    length: 16,
    default: SubscriptionBillingCycle.MONTHLY,
  })
  billingCycle!: SubscriptionBillingCycle;

  @Column({
    type: 'varchar',
    length: 20,
    default: SubscriptionStatus.TRIALING,
  })
  status!: SubscriptionStatus;

  @Column({ name: 'plan_id', type: 'int', nullable: true })
  planId?: number;

  @ManyToOne(() => SubscriptionPlan, { nullable: true })
  @JoinColumn({ name: 'plan_id' })
  plan?: SubscriptionPlan;

  // Prix mensuel en centimes (pour affichage)
  @Column({ name: 'monthly_price_cents', type: 'int', default: 0 })
  monthlyPriceCents!: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency!: string;

  // Limites du plan
  @Column({ name: 'max_staff', type: 'int', default: 5 })
  maxStaff!: number;

  @Column({ name: 'max_patients', type: 'int', default: 100 })
  maxPatients!: number;

  @Column({ name: 'max_monthly_consultations', type: 'int', default: 200 })
  maxMonthlyConsultations!: number;

  // ✅ NOUVELLES LIMITES: Hospitalisation & Chirurgie
  @Column({ name: 'max_active_hospitalizations', type: 'int', default: 5 })
  maxActiveHospitalizations!: number;

  @Column({ name: 'max_monthly_surgeries', type: 'int', default: 10 })
  maxMonthlySurgeries!: number;

  @Column({ name: 'has_ia_features', type: 'boolean', default: false })
  hasIAFeatures!: boolean;

  @Column({ name: 'has_advanced_reports', type: 'boolean', default: false })
  hasAdvancedReports!: boolean;

  @Column({ name: 'has_multi_department', type: 'boolean', default: false })
  hasMultiDepartment!: boolean;

  @Column({ name: 'has_api_access', type: 'boolean', default: false })
  hasApiAccess!: boolean;

  @Column({ name: 'has_schedule_access', type: 'boolean', default: false })
  hasScheduleAccess!: boolean;

  @Column({ name: 'feature_pharmacy', type: 'boolean', default: false })
  featurePharmacy!: boolean;

  @Column({ name: 'feature_messaging', type: 'boolean', default: false })
  featureMessaging!: boolean;

  @Column({
    name: 'modules_enabled',
    type: 'jsonb',
    default: () =>
      '\'{"patients": true, "consultations": true, "hospitalizations": true, "ia_consultations": true, "ia_hospitalizations": true}\'::jsonb',
  })
  modulesEnabled!: SubscriptionModulesEnabled;

  // Dates importantes
  @Column({ name: 'trial_start', type: 'timestamp', nullable: true })
  trialStart?: Date;

  @Column({ name: 'trial_end', type: 'timestamp', nullable: true })
  trialEnd?: Date;

  @Column({ name: 'current_period_start', type: 'timestamp', nullable: true })
  currentPeriodStart?: Date;

  @Column({ name: 'current_period_end', type: 'timestamp', nullable: true })
  currentPeriodEnd?: Date;

  @Column({ name: 'canceled_at', type: 'timestamp', nullable: true })
  canceledAt?: Date;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes utilitaires
  isActive(): boolean {
    return (
      this.status === SubscriptionStatus.ACTIVE ||
      this.status === SubscriptionStatus.TRIALING
    );
  }

  isTrialing(): boolean {
    return this.status === SubscriptionStatus.TRIALING;
  }

  isCanceled(): boolean {
    return this.status === SubscriptionStatus.CANCELED;
  }

  isPastDue(): boolean {
    return this.status === SubscriptionStatus.PAST_DUE;
  }

  getNormalizedModulesEnabled(): SubscriptionModulesEnabled {
    return normalizeSubscriptionModulesEnabled(this.modulesEnabled);
  }

  isModuleEnabled(module: keyof SubscriptionModulesEnabled): boolean {
    return this.getNormalizedModulesEnabled()[module] !== false;
  }

  /**
   * Jours restants avant la fin de la période
   */
  getDaysRemaining(): number {
    if (!this.currentPeriodEnd) return 0;
    const now = new Date();
    const end = new Date(this.currentPeriodEnd);
    const diff = end.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  /**
   * Jours restants de la période d'essai
   */
  getTrialDaysRemaining(): number {
    if (!this.trialEnd || this.status !== SubscriptionStatus.TRIALING) return 0;
    const now = new Date();
    const end = new Date(this.trialEnd);
    const diff = end.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  canAccessFeature(
    feature:
      | 'hasIAFeatures'
      | 'hasAdvancedReports'
      | 'hasMultiDepartment'
      | 'hasApiAccess',
  ): boolean {
    return this.isActive() && this[feature];
  }
}
