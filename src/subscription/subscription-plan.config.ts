import {
  PlanType,
  Subscription,
  SubscriptionBillingCycle,
  SubscriptionStatus,
  SubscriptionModulesEnabled,
  getDefaultSubscriptionModulesEnabled,
  normalizeSubscriptionModulesEnabled,
} from './subscription.entity';

export const DEFAULT_TRIAL_DAYS = 15;
export const DEFAULT_BILLING_DAYS = 30;
export const DEFAULT_YEARLY_BILLING_DAYS = 365;

export interface SubscriptionPlanConfig {
  monthlyPriceCents: number;
  currency: string;
  maxStaff: number;
  maxPatients: number;
  maxMonthlyConsultations: number;
  maxActiveHospitalizations: number;
  maxMonthlySurgeries: number;
  maxMonthlyFollowups: number;
  maxMonthlyIaConsultations: number;
  maxMonthlyIaFollowups: number;
  hasIAFeatures: boolean;
  hasAdvancedReports: boolean;
  hasMultiDepartment: boolean;
  hasApiAccess: boolean;
  hasScheduleAccess: boolean;
}

export const PLAN_CONFIGS: Record<PlanType, SubscriptionPlanConfig> = {
  [PlanType.FREE]: {
    monthlyPriceCents: 0,
    currency: 'USD',
    maxStaff: 3,
    maxPatients: 30,
    maxMonthlyConsultations: 60,
    maxActiveHospitalizations: 30,
    maxMonthlySurgeries: 10,
    maxMonthlyFollowups: 30,
    maxMonthlyIaConsultations: 10,
    maxMonthlyIaFollowups: 5,
    hasIAFeatures: true,
    hasAdvancedReports: false,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: false,
  },
  [PlanType.STARTER]: {
    monthlyPriceCents: 3000,
    currency: 'USD',
    maxStaff: 10,
    maxPatients: 100,
    maxMonthlyConsultations: 200,
    maxActiveHospitalizations: 100,
    maxMonthlySurgeries: 50,
    maxMonthlyFollowups: 100,
    maxMonthlyIaConsultations: 100,
    maxMonthlyIaFollowups: 50,
    hasIAFeatures: true,
    hasAdvancedReports: false,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: true,
  },
  [PlanType.PROFESSIONAL]: {
    monthlyPriceCents: 6000,
    currency: 'USD',
    maxStaff: 70,
    maxPatients: 250,
    maxMonthlyConsultations: 500,
    maxActiveHospitalizations: 250,
    maxMonthlySurgeries: 150,
    maxMonthlyFollowups: 250,
    maxMonthlyIaConsultations: 250,
    maxMonthlyIaFollowups: 100,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: true,
    hasScheduleAccess: true,
  },
  [PlanType.PRO_PLUS]: {
    monthlyPriceCents: 12000,
    currency: 'USD',
    maxStaff: 150,
    maxPatients: 500,
    maxMonthlyConsultations: 1000,
    maxActiveHospitalizations: 500,
    maxMonthlySurgeries: 300,
    maxMonthlyFollowups: 500,
    maxMonthlyIaConsultations: 500,
    maxMonthlyIaFollowups: 200,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: true,
    hasScheduleAccess: true,
  },
  [PlanType.ENTERPRISE]: {
    monthlyPriceCents: 0,
    currency: 'USD',
    maxStaff: -1,
    maxPatients: -1,
    maxMonthlyConsultations: -1,
    maxActiveHospitalizations: -1,
    maxMonthlySurgeries: -1,
    maxMonthlyFollowups: -1,
    maxMonthlyIaConsultations: -1,
    maxMonthlyIaFollowups: -1,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: true,
    hasScheduleAccess: true,
  },
};

export const PLAN_ALIAS_MAP: Record<string, PlanType> = {
  free: PlanType.FREE,
  starter: PlanType.STARTER,
  start: PlanType.STARTER,
  professional: PlanType.PROFESSIONAL,
  pro: PlanType.PROFESSIONAL,
  pro_plus: PlanType.PRO_PLUS,
  proplus: PlanType.PRO_PLUS,
  enterprise: PlanType.ENTERPRISE,
  entreprise: PlanType.ENTERPRISE,
};

export function resolvePlanType(
  value: string | PlanType | null | undefined,
): PlanType {
  if (!value) {
    return PlanType.FREE;
  }

  const normalized = value.toString().trim().toLowerCase();
  return PLAN_ALIAS_MAP[normalized] ?? PlanType.FREE;
}

export function getPlanConfig(
  planType: string | PlanType,
): SubscriptionPlanConfig {
  const resolved = resolvePlanType(planType);
  return PLAN_CONFIGS[resolved];
}

export function applyPlanConfig(
  subscription: Subscription,
  planType: string | PlanType,
): Subscription {
  const resolvedPlan = resolvePlanType(planType);
  const config = getPlanConfig(resolvedPlan);

  subscription.planType = resolvedPlan;
  subscription.monthlyPriceCents = config.monthlyPriceCents;
  subscription.currency = config.currency;

  subscription.maxStaff = config.maxStaff;
  subscription.maxPatients = config.maxPatients;
  subscription.maxMonthlyConsultations = config.maxMonthlyConsultations;
  subscription.maxActiveHospitalizations = config.maxActiveHospitalizations;
  subscription.maxMonthlySurgeries = config.maxMonthlySurgeries;

  subscription.hasIAFeatures = config.hasIAFeatures;
  subscription.hasAdvancedReports = config.hasAdvancedReports;
  subscription.hasMultiDepartment = config.hasMultiDepartment;
  subscription.hasApiAccess = config.hasApiAccess;
  subscription.hasScheduleAccess = config.hasScheduleAccess;
  subscription.modulesEnabled = getDefaultModulesEnabledForPlan(resolvedPlan);

  return subscription;
}

export function getDefaultModulesEnabledForPlan(
  _planType: string | PlanType,
): SubscriptionModulesEnabled {
  return getDefaultSubscriptionModulesEnabled();
}

export function getBillingDaysForCycle(
  billingCycle: SubscriptionBillingCycle | string | null | undefined,
): number {
  return billingCycle === SubscriptionBillingCycle.YEARLY
    ? DEFAULT_YEARLY_BILLING_DAYS
    : DEFAULT_BILLING_DAYS;
}

export function normalizeBillingCycle(
  value: SubscriptionBillingCycle | string | null | undefined,
): SubscriptionBillingCycle {
  return String(value || '').toLowerCase() === SubscriptionBillingCycle.YEARLY
    ? SubscriptionBillingCycle.YEARLY
    : SubscriptionBillingCycle.MONTHLY;
}

export function ensureSubscriptionDefaults(
  subscription: Subscription,
): Subscription {
  subscription.billingCycle = normalizeBillingCycle(subscription.billingCycle);
  subscription.modulesEnabled = normalizeSubscriptionModulesEnabled(
    subscription.modulesEnabled,
  );
  return subscription;
}

export function isSubscriptionWritable(status: SubscriptionStatus): boolean {
  return (
    status === SubscriptionStatus.ACTIVE ||
    status === SubscriptionStatus.TRIALING
  );
}
