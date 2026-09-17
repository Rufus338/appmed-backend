import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import {
  PlanType,
  Subscription,
  normalizeSubscriptionModulesEnabled,
  SubscriptionPaymentProvider,
  SubscriptionStatus,
} from './subscription.entity';
import { User } from '../user/user.entity';
import {
  MembershipStatus,
  StaffMembership,
} from '../staff/entities/staff-membership.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import {
  DEFAULT_TRIAL_DAYS,
  applyPlanConfig,
  ensureSubscriptionDefaults,
  getBillingDaysForCycle,
  getDefaultModulesEnabledForPlan,
  getPlanConfig,
  normalizeBillingCycle,
  resolvePlanType,
} from './subscription-plan.config';
import {
  QuotaModuleType,
  QUOTA_REACHED_MESSAGE,
  SUBSCRIPTION_EXPIRED_MESSAGE,
} from '../quota/quota.types';
import { QuotaService } from '../quota/services/quota.service';
import { SubscriptionBillingCycle } from './subscription.entity';
import { DeploymentService } from '../deployment/deployment.service';
import { EntitlementService } from '../deployment/entitlement/entitlement.service';
import { EntitlementModule } from '../deployment/entitlement/entitlement.types';

const WHATSAPP_CONTACT = '+243981877500';

type LimitType =
  | 'staff'
  | 'patients'
  | 'consultations'
  | 'hospitalizations'
  | 'surgeries';

type PaidPlanType = 'starter' | 'professional' | 'pro_plus' | 'enterprise';

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly configService: ConfigService,
    private readonly quotaService: QuotaService,
    @Optional()
    @InjectRepository(StaffMembership)
    private readonly staffMembershipRepo?: Repository<StaffMembership>,
    @Optional()
    @InjectRepository(ActeChirurgical)
    private readonly acteChirurgicalRepo?: Repository<ActeChirurgical>,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly entitlementService?: EntitlementService,
  ) {}

  // =============================================================================================
  // PUBLIC READ API
  // =============================================================================================

  async getSubscription(userId: number): Promise<Subscription | null> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
      relations: ['user'],
    });

    if (!subscription) {
      return null;
    }

    return this.normalizeSubscriptionState(subscription);
  }

  async getOrCreateDefaultSubscription(userId: number): Promise<Subscription> {
    let subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      // ✅ ON_PREMISE: jamais d'abonnement SaaS FREE/TRIALING — abonnement
      // transitoire non persisté, les droits venant de la licence.
      if (
        this.deploymentService &&
        (await this.deploymentService.isOnPremise())
      ) {
        return this.buildOnPremiseTransientSubscription(userId);
      }
      subscription = await this.createDefaultTrialSubscription(userId);
    }

    return this.normalizeSubscriptionState(subscription);
  }

  async getNormalizedSubscriptionForUser(
    userId: number,
    existingSubscription?: Subscription | null,
  ): Promise<Subscription> {
    if (existingSubscription) {
      return this.normalizeSubscriptionState(existingSubscription);
    }

    return this.getOrCreateDefaultSubscription(userId);
  }

  getSubscriptionLimits(
    subscription: Pick<
      Subscription,
      | 'planType'
      | 'maxStaff'
      | 'maxPatients'
      | 'maxMonthlyConsultations'
      | 'maxActiveHospitalizations'
      | 'maxMonthlySurgeries'
    >,
  ) {
    const config = getPlanConfig(subscription.planType);

    return {
      maxStaff: subscription.maxStaff,
      maxPatients: subscription.maxPatients,
      maxMonthlyConsultations: subscription.maxMonthlyConsultations,
      maxActiveHospitalizations: subscription.maxActiveHospitalizations,
      maxMonthlySurgeries: subscription.maxMonthlySurgeries,
      maxMonthlyFollowups: config.maxMonthlyFollowups,
      maxMonthlyIaConsultations: config.maxMonthlyIaConsultations,
      maxMonthlyIaFollowups: config.maxMonthlyIaFollowups,
    };
  }

  getSubscriptionFeatures(
    subscription: Pick<
      Subscription,
      | 'hasIAFeatures'
      | 'hasAdvancedReports'
      | 'hasMultiDepartment'
      | 'hasApiAccess'
      | 'hasScheduleAccess'
      | 'featurePharmacy'
      | 'featureMessaging'
      | 'planType'
    >,
  ) {
    // Utiliser la config du plan comme source de vérité pour les feature flags.
    // Les colonnes de l'entité peuvent être à false pour des souscriptions
    // créées avant l'ajout de ces colonnes.
    const config = getPlanConfig(subscription.planType);

    return {
      hasIAFeatures: subscription.hasIAFeatures ?? config.hasIAFeatures,
      hasAdvancedReports: subscription.hasAdvancedReports ?? config.hasAdvancedReports,
      hasMultiDepartment: subscription.hasMultiDepartment ?? config.hasMultiDepartment,
      hasApiAccess: subscription.hasApiAccess ?? config.hasApiAccess,
      hasScheduleAccess: subscription.hasScheduleAccess ?? config.hasScheduleAccess,
      featurePharmacy: subscription.featurePharmacy || config.featurePharmacy,
      featureMessaging: subscription.featureMessaging || config.featureMessaging,
    };
  }

  buildSubscriptionView(subscription: Subscription) {
    ensureSubscriptionDefaults(subscription);

    const config = getPlanConfig(subscription.planType);

    return {
      id: subscription.id,
      plan: subscription.planType,
      planType: subscription.planType,
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      monthlyPrice:
        (subscription.monthlyPriceCents ?? config.monthlyPriceCents) / 100,
      monthlyPriceCents:
        subscription.monthlyPriceCents ?? config.monthlyPriceCents,
      currency: subscription.currency || config.currency,
      currentPeriodStart: subscription.currentPeriodStart ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd ?? null,
      periodStart: subscription.currentPeriodStart ?? null,
      periodEnd: subscription.currentPeriodEnd ?? null,
      daysRemaining: this.resolveDaysRemaining(subscription),
      trialStart: subscription.trialStart ?? null,
      trialEnd: subscription.trialEnd ?? null,
      trialDaysRemaining: this.resolveTrialDaysRemaining(subscription),
      modulesEnabled: this.getNormalizedModulesEnabled(subscription),
      limits: this.getSubscriptionLimits(subscription),
      features: this.getSubscriptionFeatures(subscription),
      isActive: this.isSubscriptionActive(subscription),
      isTrialing: this.isSubscriptionTrialing(subscription),
      canceledAt: subscription.canceledAt ?? null,
    };
  }

  async getQuotaUsageSummary(userId: number) {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    const subscriptionView = this.buildSubscriptionView(subscription);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    monthEnd.setMilliseconds(-1);

    const [
      patientsState,
      consultationsState,
      hospitalizationsState,
      staffState,
      iaConsultationsState,
      iaFollowupsState,
      monthlySurgeries,
    ] = await Promise.all([
      this.quotaService.getQuotaState(userId, QuotaModuleType.PATIENTS),
      this.quotaService.getQuotaState(userId, QuotaModuleType.CONSULTATIONS),
      this.quotaService.getQuotaState(userId, QuotaModuleType.HOSPITALIZATIONS),
      this.quotaService.getQuotaState(userId, QuotaModuleType.STAFF),
      this.quotaService.getQuotaState(userId, QuotaModuleType.IA_CONSULTATIONS),
      this.quotaService.getQuotaState(userId, QuotaModuleType.IA_FOLLOWUPS),
      this.resolveMonthlySurgeriesCount(userId, monthStart, monthEnd),
    ]);

    return {
      quotas: {
        patients: this.buildQuotaMetric(
          'Patients',
          patientsState.used,
          patientsState.limit,
        ),
        consultations: this.buildQuotaMetric(
          'Consultations',
          consultationsState.used,
          consultationsState.limit,
        ),
        hospitalizations: this.buildQuotaMetric(
          'Hospitalisations',
          hospitalizationsState.used,
          hospitalizationsState.limit,
        ),
        staff: this.buildQuotaMetric(
          'Personnel (ce cycle)',
          staffState.used,
          staffState.limit,
        ),
        surgeries: this.buildQuotaMetric(
          'Chirurgies',
          monthlySurgeries,
          subscriptionView.limits.maxMonthlySurgeries,
        ),
        iaConsultations: this.buildQuotaMetric(
          'IA consultations',
          iaConsultationsState.used,
          iaConsultationsState.limit,
        ),
        iaFollowups: this.buildQuotaMetric(
          'IA suivis hospitalisation',
          iaFollowupsState.used,
          iaFollowupsState.limit,
        ),
      },
      subscription: {
        ...subscriptionView,
        renewalContact: `https://wa.me/${WHATSAPP_CONTACT}`,
      },
      updatedAt: now.toISOString(),
    };
  }

  getPlansInfo() {
    const plans: Array<{ type: PlanType; name: string; description: string }> =
      [
        {
          type: PlanType.FREE,
          name: 'Free',
          description: 'Idéal pour démarrer',
        },
        {
          type: PlanType.STARTER,
          name: 'Starter',
          description: 'Pour petites structures',
        },
        {
          type: PlanType.PROFESSIONAL,
          name: 'Professional',
          description: 'Pour cliniques en croissance',
        },
        {
          type: PlanType.PRO_PLUS,
          name: 'Pro Plus',
          description: 'Pour usage intensif',
        },
        {
          type: PlanType.ENTERPRISE,
          name: 'Enterprise',
          description: 'Sans limite',
        },
      ];

    return plans.map((plan) => {
      const config = getPlanConfig(plan.type);
      return {
        type: plan.type,
        name: plan.name,
        description: plan.description,
        billingCycles: [
          SubscriptionBillingCycle.MONTHLY,
          SubscriptionBillingCycle.YEARLY,
        ],
        monthlyPrice: config.monthlyPriceCents / 100,
        currency: config.currency,
        limits: {
          maxStaff: config.maxStaff,
          maxPatients: config.maxPatients,
          maxMonthlyConsultations: config.maxMonthlyConsultations,
          maxActiveHospitalizations: config.maxActiveHospitalizations,
          maxMonthlySurgeries: config.maxMonthlySurgeries,
          maxMonthlyFollowups: config.maxMonthlyFollowups,
          maxMonthlyIaConsultations: config.maxMonthlyIaConsultations,
          maxMonthlyIaFollowups: config.maxMonthlyIaFollowups,
        },
        features: {
          hasIAFeatures: config.hasIAFeatures,
          hasAdvancedReports: config.hasAdvancedReports,
          hasMultiDepartment: config.hasMultiDepartment,
          hasApiAccess: config.hasApiAccess,
          hasScheduleAccess: config.hasScheduleAccess,
        },
        modulesEnabled: getDefaultModulesEnabledForPlan(plan.type),
      };
    });
  }

  // =============================================================================================
  // PUBLIC WRITE API (NO PAYMENT)
  // =============================================================================================

  async changePlan(
    userId: number,
    newPlanType: PlanType,
  ): Promise<Subscription> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    const resolvedPlan = resolvePlanType(newPlanType);

    const now = new Date();
    applyPlanConfig(subscription, resolvedPlan);
    subscription.billingCycle = SubscriptionBillingCycle.MONTHLY;

    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.paymentProvider = SubscriptionPaymentProvider.MANUAL;
    subscription.externalCustomerId = undefined;
    subscription.externalSubscriptionId = undefined;
    subscription.externalPriceId = undefined;
    subscription.stripeCustomerId = undefined;
    subscription.stripeSubscriptionId = undefined;
    subscription.stripePriceId = undefined;
    subscription.canceledAt = undefined;
    subscription.currentPeriodStart = now;
    subscription.currentPeriodEnd = this.addDays(
      now,
      this.getBillingDays(subscription.billingCycle),
    );

    const saved = await this.persistSubscription(subscription);
    await this.quotaService.resetMonthlyQuota(userId);
    return saved;
  }

  async cancelSubscription(
    userId: number,
    immediately: boolean = false,
  ): Promise<Subscription> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (resolvePlanType(subscription.planType) === PlanType.FREE) {
      throw new BadRequestException("Impossible d'annuler le plan gratuit");
    }

    const now = new Date();

    if (immediately) {
      applyPlanConfig(subscription, PlanType.FREE);
      subscription.billingCycle = SubscriptionBillingCycle.MONTHLY;
      subscription.status = SubscriptionStatus.ACTIVE;
      subscription.currentPeriodStart = now;
      subscription.currentPeriodEnd = this.addDays(
        now,
        this.getBillingDays(subscription.billingCycle),
      );
      subscription.canceledAt = now;
    } else {
      subscription.status = SubscriptionStatus.CANCELED;
      subscription.canceledAt =
        subscription.currentPeriodEnd ??
        this.addDays(now, this.getBillingDays());
    }

    return this.persistSubscription(subscription);
  }

  async reactivateSubscription(userId: number): Promise<Subscription> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (resolvePlanType(subscription.planType) === PlanType.FREE) {
      throw new BadRequestException(
        "Le plan gratuit n'a pas besoin de réactivation.",
      );
    }

    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.canceledAt = undefined;

    const now = new Date();
    if (
      !subscription.currentPeriodEnd ||
      subscription.currentPeriodEnd.getTime() <= now.getTime()
    ) {
      subscription.currentPeriodStart = now;
      subscription.currentPeriodEnd = this.addDays(
        now,
        this.getBillingDays(subscription.billingCycle),
      );
      await this.quotaService.resetMonthlyQuota(userId);
    }

    return this.persistSubscription(subscription);
  }

  async activatePlanForUser(
    userId: number,
    planType: PaidPlanType,
    billingCycle:
      | SubscriptionBillingCycle
      | string = SubscriptionBillingCycle.MONTHLY,
  ) {
    const subscription = await this.activatePlanSubscription(
      userId,
      planType,
      billingCycle,
    );

    return {
      ok: true,
      message: `Plan ${subscription.planType} activé avec succès.`,
      subscription: this.buildSubscriptionView(subscription),
    };
  }

  async activatePlanSubscription(
    userId: number,
    planType: PaidPlanType,
    billingCycle:
      | SubscriptionBillingCycle
      | string = SubscriptionBillingCycle.MONTHLY,
  ): Promise<Subscription> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    const resolvedPlan = resolvePlanType(planType);
    if (resolvedPlan === PlanType.FREE) {
      throw new BadRequestException('Plan invalide.');
    }

    applyPlanConfig(subscription, resolvedPlan);
    subscription.billingCycle = normalizeBillingCycle(billingCycle);
    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.paymentProvider = SubscriptionPaymentProvider.MANUAL;
    subscription.externalCustomerId = undefined;
    subscription.externalSubscriptionId = undefined;
    subscription.externalPriceId = undefined;
    subscription.stripeCustomerId = undefined;
    subscription.stripeSubscriptionId = undefined;
    subscription.stripePriceId = undefined;
    subscription.trialEnd = new Date();

    const now = new Date();
    subscription.currentPeriodStart = now;
    subscription.currentPeriodEnd = this.addDays(
      now,
      this.getBillingDays(subscription.billingCycle),
    );

    const saved = await this.persistSubscription(subscription);
    await this.quotaService.resetMonthlyQuota(userId);
    return saved;
  }

  async processExpiredManualSubscriptions(
    limit: number = 1000,
    dryRun: boolean = false,
  ): Promise<{ checked: number; downgraded: number }> {
    const safeLimit = Math.min(Math.max(Number(limit || 1000), 1), 5000);
    const now = new Date();

    const candidates = await this.subscriptionRepo
      .createQueryBuilder('s')
      .where('s.planType != :freePlan', { freePlan: PlanType.FREE })
      .andWhere('s.currentPeriodEnd IS NOT NULL')
      .andWhere('s.currentPeriodEnd <= :now', { now })
      .andWhere('s.status IN (:...statuses)', {
        statuses: [
          SubscriptionStatus.ACTIVE,
          SubscriptionStatus.CANCELED,
          SubscriptionStatus.PAST_DUE,
          SubscriptionStatus.UNPAID,
        ],
      })
      .andWhere(
        '(s.externalSubscriptionId IS NULL OR s.externalSubscriptionId = :empty)',
        { empty: '' },
      )
      .andWhere(
        '(s.stripeSubscriptionId IS NULL OR s.stripeSubscriptionId = :empty)',
        { empty: '' },
      )
      .orderBy('s.currentPeriodEnd', 'ASC')
      .limit(safeLimit)
      .getMany();

    if (dryRun) {
      return {
        checked: candidates.length,
        downgraded: candidates.length,
      };
    }

    for (const subscription of candidates) {
      subscription.status = SubscriptionStatus.EXPIRED;
      subscription.canceledAt = now;
    }

    if (candidates.length > 0) {
      await this.subscriptionRepo.save(candidates);
    }

    return {
      checked: candidates.length,
      downgraded: candidates.length,
    };
  }

  // =============================================================================================
  // QUOTA HELPERS (BACKEND-ONLY ENFORCEMENT)
  // =============================================================================================

  async canAddStaff(userId: number, currentCount: number): Promise<boolean> {
    try {
      await this.checkLimits(userId, 'staff', currentCount);
      return true;
    } catch {
      return false;
    }
  }

  async canAddPatient(userId: number, currentCount: number): Promise<boolean> {
    try {
      await this.checkLimits(userId, 'patients', currentCount);
      return true;
    } catch {
      return false;
    }
  }

  async canCreateHospitalization(
    userId: number,
    currentActiveCount: number,
  ): Promise<boolean> {
    try {
      await this.checkLimits(userId, 'hospitalizations', currentActiveCount);
      return true;
    } catch {
      return false;
    }
  }

  async canCreateSurgery(
    userId: number,
    currentMonthlyCount: number,
  ): Promise<boolean> {
    try {
      await this.checkLimits(userId, 'surgeries', currentMonthlyCount);
      return true;
    } catch {
      return false;
    }
  }

  async canUseIAAnalysis(userId: number): Promise<boolean> {
    // ✅ ON_PREMISE: l'IA dépend du contrat IA, pas de l'abonnement SaaS.
    if (
      this.deploymentService &&
      this.entitlementService &&
      (await this.deploymentService.isOnPremise())
    ) {
      const allowance = await this.entitlementService.getAiAllowance(userId);
      return allowance.enabled;
    }

    const subscription = await this.getOrCreateDefaultSubscription(userId);
    return (
      this.isSubscriptionActive(subscription) && subscription.hasIAFeatures
    );
  }

  async checkLimits(
    userId: number,
    type: LimitType,
    currentCount: number,
  ): Promise<void> {
    // ✅ ON_PREMISE: écriture autorisée par la licence ; limites contractuelles
    // uniquement (absent = illimité). Aucune dépendance au plan SaaS.
    if (
      this.deploymentService &&
      this.entitlementService &&
      (await this.deploymentService.isOnPremise())
    ) {
      const writeAllowed =
        await this.entitlementService.isWriteAllowed(userId);
      if (!writeAllowed) {
        throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
      }

      const mapped = this.mapLimitTypeToEntitlementModule(type);
      if (mapped) {
        const limit = await this.entitlementService.getLimit(userId, mapped);
        if (limit !== -1 && currentCount >= limit) {
          throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
        }
      }
      return;
    }

    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return;
    }

    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (!this.isSubscriptionActive(subscription)) {
      throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
    }

    // Essai = écriture illimitée
    if (this.isSubscriptionTrialing(subscription)) {
      return;
    }

    const limitsByType: Record<LimitType, number> = {
      staff: subscription.maxStaff,
      patients: subscription.maxPatients,
      consultations: subscription.maxMonthlyConsultations,
      hospitalizations: subscription.maxActiveHospitalizations,
      surgeries: subscription.maxMonthlySurgeries,
    };

    const limit = limitsByType[type];
    if (limit !== -1 && currentCount >= limit) {
      throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
    }
  }

  /**
   * Quotas appliqués uniquement aux nouvelles inscriptions.
   * Les comptes plus anciens que la date de bascule sont exemptés.
   */
  async isQuotaExemptForLegacyUser(userId: number): Promise<boolean> {
    const rawCutoff =
      this.configService.get<string>('QUOTA_ENFORCEMENT_START_DATE') ||
      '2026-03-16T00:00:00Z';
    const cutoff = new Date(rawCutoff);

    if (Number.isNaN(cutoff.getTime())) {
      return false;
    }

    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'createdAt'],
    });

    if (!user?.createdAt) {
      return false;
    }

    return user.createdAt < cutoff;
  }

  // =============================================================================================
  // PAYMENT API DISABLED (HARD REQUIREMENT)
  // =============================================================================================

  async createCheckoutSession(..._args: any[]): Promise<never> {
    throw new ForbiddenException(
      `Paiements désactivés. Contactez-nous sur WhatsApp ${WHATSAPP_CONTACT}`,
    );
  }

  async createSubscription(..._args: any[]): Promise<never> {
    throw new ForbiddenException(
      `Paiements désactivés. Contactez-nous sur WhatsApp ${WHATSAPP_CONTACT}`,
    );
  }

  async createCustomerPortalSession(..._args: any[]): Promise<never> {
    throw new ForbiddenException(
      `Paiements désactivés. Contactez-nous sur WhatsApp ${WHATSAPP_CONTACT}`,
    );
  }

  async handleProviderWebhook(..._args: any[]): Promise<void> {
    this.logger.warn('Webhook paiement ignoré: paiements désactivés.');
  }

  // =============================================================================================
  // INTERNAL HELPERS
  // =============================================================================================

  private buildOnPremiseTransientSubscription(userId: number): Subscription {
    const now = new Date();
    const subscription = this.subscriptionRepo.create({
      userId,
      status: SubscriptionStatus.ACTIVE,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
    });
    applyPlanConfig(subscription, PlanType.ENTERPRISE);
    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.currentPeriodStart = now;
    subscription.currentPeriodEnd = this.addDays(now, 3650);
    return subscription;
  }

  private async createDefaultTrialSubscription(
    userId: number,
  ): Promise<Subscription> {
    // ✅ ON_PREMISE: garde défensive — aucun abonnement SaaS ne doit être créé.
    if (
      this.deploymentService &&
      (await this.deploymentService.isOnPremise())
    ) {
      throw new ForbiddenException(
        "Aucun abonnement SaaS n'est créé pour une installation on-premise.",
      );
    }

    const userExists = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id'],
    });
    if (!userExists) {
      throw new NotFoundException('Structure non trouvée');
    }

    const now = new Date();
    const trialEnd = this.addDays(now, this.getTrialDays());

    const subscription = this.subscriptionRepo.create({
      userId,
      status: SubscriptionStatus.TRIALING,
      paymentProvider: SubscriptionPaymentProvider.MANUAL,
      trialStart: now,
      trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
    });

    applyPlanConfig(subscription, PlanType.FREE);
    return this.subscriptionRepo.save(subscription);
  }

  private async normalizeSubscriptionState(
    subscription: Subscription,
  ): Promise<Subscription> {
    // ✅ ON_PREMISE: abonnement transitoire non persisté (pas d'id) — ne rien écrire.
    if (!subscription.id) {
      ensureSubscriptionDefaults(subscription);
      return subscription;
    }

    const now = new Date();
    ensureSubscriptionDefaults(subscription);
    let changed = false;

    // Trial expiré -> FREE active (écriture autorisée en FREE selon quotas)
    if (
      subscription.status === SubscriptionStatus.TRIALING &&
      subscription.trialEnd &&
      subscription.trialEnd.getTime() <= now.getTime()
    ) {
      subscription.status = SubscriptionStatus.ACTIVE;
      applyPlanConfig(subscription, PlanType.FREE);
      subscription.billingCycle = SubscriptionBillingCycle.MONTHLY;
      subscription.currentPeriodStart = now;
      subscription.currentPeriodEnd = this.addDays(
        now,
        this.getBillingDays(subscription.billingCycle),
      );
      changed = true;
    }

    // Plan payant manuel expiré -> EXPIRED (écriture bloquée)
    const planType = resolvePlanType(subscription.planType);
    if (
      planType !== PlanType.FREE &&
      subscription.status === SubscriptionStatus.ACTIVE &&
      subscription.currentPeriodEnd &&
      subscription.currentPeriodEnd.getTime() <= now.getTime() &&
      !subscription.externalSubscriptionId &&
      !subscription.stripeSubscriptionId
    ) {
      subscription.status = SubscriptionStatus.EXPIRED;
      subscription.canceledAt = now;
      changed = true;
    }

    // Free ne doit jamais rester expiré
    if (
      planType === PlanType.FREE &&
      subscription.status === SubscriptionStatus.EXPIRED
    ) {
      subscription.status = SubscriptionStatus.ACTIVE;
      changed = true;
    }

    if (!changed) {
      return subscription;
    }

    return this.persistSubscription(subscription);
  }

  private getTrialDays(): number {
    const configured = Number(
      this.configService.get('SUBSCRIPTION_DEFAULT_TRIAL_DAYS') ??
        DEFAULT_TRIAL_DAYS,
    );
    return Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_TRIAL_DAYS;
  }

  private getBillingDays(
    billingCycle: SubscriptionBillingCycle = SubscriptionBillingCycle.MONTHLY,
  ): number {
    const normalizedCycle = normalizeBillingCycle(billingCycle);
    const defaultDays = getBillingDaysForCycle(normalizedCycle);
    const configKey =
      normalizedCycle === SubscriptionBillingCycle.YEARLY
        ? 'SUBSCRIPTION_YEARLY_BILLING_PERIOD_DAYS'
        : 'SUBSCRIPTION_BILLING_PERIOD_DAYS';
    const configured = Number(this.configService.get(configKey) ?? defaultDays);
    return Number.isFinite(configured) && configured > 0
      ? configured
      : defaultDays;
  }

  private addDays(base: Date, days: number): Date {
    const value = new Date(base);
    value.setDate(value.getDate() + days);
    return value;
  }

  private async persistSubscription(
    subscription: Subscription,
  ): Promise<Subscription> {
    const saved = await this.subscriptionRepo.save(subscription);
    return (saved ?? subscription) as Subscription;
  }

  private buildQuotaMetric(
    label: string,
    usedValue: number,
    limitValue: number | null | undefined,
  ) {
    const used = Math.max(0, Number(usedValue || 0));
    const limit =
      typeof limitValue === 'number' && Number.isFinite(limitValue)
        ? limitValue
        : -1;

    if (limit < 0) {
      return {
        label,
        used,
        limit: -1,
        remaining: -1,
        percentage: 0,
        status: 'unlimited' as const,
      };
    }

    const safeLimit = Math.max(0, limit);
    const percentage =
      safeLimit === 0 ? 100 : Math.round((used / safeLimit) * 100);

    return {
      label,
      used,
      limit: safeLimit,
      remaining: Math.max(safeLimit - used, 0),
      percentage,
      status:
        percentage >= 100
          ? ('danger' as const)
          : percentage >= 80
            ? ('warning' as const)
            : ('normal' as const),
    };
  }

  private mapLimitTypeToEntitlementModule(
    type: LimitType,
  ): EntitlementModule | null {
    switch (type) {
      case 'staff':
        return EntitlementModule.STAFF;
      case 'patients':
        return EntitlementModule.PATIENTS;
      case 'consultations':
        return EntitlementModule.CONSULTATIONS;
      case 'hospitalizations':
        return EntitlementModule.HOSPITALIZATIONS;
      case 'surgeries':
        return EntitlementModule.SURGERIES;
      default:
        return null;
    }
  }

  private async resolveActiveStaffCount(
    structurePublicId?: string | null,
  ): Promise<number> {
    if (!structurePublicId || !this.staffMembershipRepo) {
      return 0;
    }

    return this.staffMembershipRepo.count({
      where: {
        structureId: structurePublicId,
        status: MembershipStatus.ACTIVE,
      },
    });
  }

  private async resolveMonthlySurgeriesCount(
    userId: number,
    monthStart: Date,
    monthEnd: Date,
  ): Promise<number> {
    if (!this.acteChirurgicalRepo) {
      return 0;
    }

    return this.acteChirurgicalRepo
      .createQueryBuilder('acte')
      .where('acte.userId = :userId', { userId })
      .andWhere('acte.createdAt BETWEEN :monthStart AND :monthEnd', {
        monthStart,
        monthEnd,
      })
      .getCount();
  }

  private getNormalizedModulesEnabled(
    subscription: Pick<Subscription, 'modulesEnabled'> | null | undefined,
  ) {
    return normalizeSubscriptionModulesEnabled(subscription?.modulesEnabled);
  }

  private resolveDaysRemaining(
    subscription: Pick<Subscription, 'currentPeriodEnd'> &
      Partial<Pick<Subscription, 'getDaysRemaining'>>,
  ): number {
    if (typeof subscription.getDaysRemaining === 'function') {
      return subscription.getDaysRemaining();
    }

    if (!subscription.currentPeriodEnd) return 0;

    const end = new Date(subscription.currentPeriodEnd);
    if (Number.isNaN(end.getTime())) return 0;

    const diff = end.getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  private resolveTrialDaysRemaining(
    subscription: Pick<Subscription, 'trialEnd' | 'status'> &
      Partial<Pick<Subscription, 'getTrialDaysRemaining'>>,
  ): number {
    if (typeof subscription.getTrialDaysRemaining === 'function') {
      return subscription.getTrialDaysRemaining();
    }

    if (
      !subscription.trialEnd ||
      subscription.status !== SubscriptionStatus.TRIALING
    ) {
      return 0;
    }

    const end = new Date(subscription.trialEnd);
    if (Number.isNaN(end.getTime())) return 0;

    const diff = end.getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  private isSubscriptionActive(
    subscription: Pick<Subscription, 'status'> | null | undefined,
  ): boolean {
    return (
      subscription?.status === SubscriptionStatus.ACTIVE ||
      subscription?.status === SubscriptionStatus.TRIALING
    );
  }

  private isSubscriptionTrialing(
    subscription: Pick<Subscription, 'status'> | null | undefined,
  ): boolean {
    return subscription?.status === SubscriptionStatus.TRIALING;
  }
}
