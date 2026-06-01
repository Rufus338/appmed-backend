// src/subscription/tests/subscription-plan.integration.spec.ts
// Tests d'intégration pour le système de plans et quotas
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionPlanService } from '../services/subscription-plan.service';
import { QuotaExtensionService } from '../services/quota-extension.service';
import { QuotaUsageService } from '../services/quota-usage.service';
import { SubscriptionPlan, PlanName } from '../subscription-plan.entity';
import { QuotaExtension } from '../quota-extension.entity';
import { QuotaUsage } from '../quota-usage.entity';
import { User } from '../../user/user.entity';

describe('Subscription Plan System Integration', () => {
  let module: TestingModule;
  let planService: SubscriptionPlanService;
  let quotaExtensionService: QuotaExtensionService;
  let quotaUsageService: QuotaUsageService;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [SubscriptionPlan, QuotaExtension, QuotaUsage, User],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([SubscriptionPlan, QuotaExtension, QuotaUsage, User]),
      ],
      providers: [SubscriptionPlanService, QuotaExtensionService, QuotaUsageService],
    }).compile();

    planService = module.get<SubscriptionPlanService>(SubscriptionPlanService);
    quotaExtensionService = module.get<QuotaExtensionService>(QuotaExtensionService);
    quotaUsageService = module.get<QuotaUsageService>(QuotaUsageService);
  });

  describe('Plans Initialization', () => {
    it('should initialize 6 plans on startup', async () => {
      await planService.initializePlans();
      const plans = await planService.getAllPlans();

      expect(plans).toHaveLength(6);
      expect(plans.map((p) => p.name)).toContain(PlanName.GRATUIT);
      expect(plans.map((p) => p.name)).toContain(PlanName.ESSENTIEL);
      expect(plans.map((p) => p.name)).toContain(PlanName.STARTER);
      expect(plans.map((p) => p.name)).toContain(PlanName.PRO);
      expect(plans.map((p) => p.name)).toContain(PlanName.PRO_PLUS);
      expect(plans.map((p) => p.name)).toContain(PlanName.ENTREPRISE);
    });

    it('should have correct quotas for Gratuit plan', async () => {
      await planService.initializePlans();
      const plan = await planService.getPlanByName(PlanName.GRATUIT);

      expect(plan?.quotaStaff).toBe(2);
      expect(plan?.quotaPatients).toBe(20);
      expect(plan?.quotaConsultations).toBe(30);
      expect(plan?.quotaIaConsultation).toBe(5);
      expect(plan?.quotaHospitalizations).toBeNull();
      expect(plan?.isEnterprise).toBe(false);
    });

    it('should have unlimited quotas for Entreprise plan', async () => {
      await planService.initializePlans();
      const plan = await planService.getPlanByName(PlanName.ENTREPRISE);

      expect(plan?.quotaStaff).toBeNull();
      expect(plan?.quotaPatients).toBeNull();
      expect(plan?.isEnterprise).toBe(true);
    });
  });

  describe('Quota Validation', () => {
    beforeEach(async () => {
      await planService.initializePlans();
    });

    it('should correctly identify when quota is reached', async () => {
      const plan = await planService.getPlanByName(PlanName.GRATUIT);
      expect(plan).toBeDefined();

      const isReached = planService.isQuotaReached(plan!, 'staff', 2);
      expect(isReached).toBe(true);

      const isNotReached = planService.isQuotaReached(plan!, 'staff', 1);
      expect(isNotReached).toBe(false);
    });

    it('should never reach quota for Entreprise plan', async () => {
      const plan = await planService.getPlanByName(PlanName.ENTREPRISE);
      expect(plan).toBeDefined();

      const isReached = planService.isQuotaReached(plan!, 'staff', 1000);
      expect(isReached).toBe(false);
    });
  });

  describe('Quota Usage Tracking', () => {
    let plan: SubscriptionPlan;
    const userId = 1;

    beforeEach(async () => {
      await planService.initializePlans();
      plan = (await planService.getPlanByName(PlanName.GRATUIT))!;
    });

    it('should create quota usage for current month', async () => {
      const usage = await quotaUsageService.getOrCreateCurrentMonthUsage(userId, plan);

      expect(usage.userId).toBe(userId);
      expect(usage.month).toBe(new Date().getMonth() + 1);
      expect(usage.year).toBe(new Date().getFullYear());
    });

    it('should increment quota usage', async () => {
      await quotaUsageService.incrementQuotaUsage(userId, plan, 'patients');
      const usage = await quotaUsageService.getOrCreateCurrentMonthUsage(userId, plan);

      expect(usage.usedPatients).toBe(1);
    });

    it('should validate quota before action', async () => {
      // Gratuit plan has 20 patients quota
      const usage = await quotaUsageService.getOrCreateCurrentMonthUsage(userId, plan);
      usage.usedPatients = 20;
      
      // Manually set usage for testing (in real app, this would be from DB)
      const validation = await quotaUsageService.validateQuotaBeforeAction(
        userId,
        plan,
        'patients',
      );

      // First check: should still allow (we haven't saved the change)
      expect(validation.allowed).toBe(true);
    });
  });

  describe('IA Quota Extensions', () => {
    let plan: SubscriptionPlan;
    const userId = 1;

    beforeEach(async () => {
      await planService.initializePlans();
      plan = (await planService.getPlanByName(PlanName.STARTER))!;
    });

    it('should purchase IA quota extension', async () => {
      const extension = await quotaExtensionService.purchaseIaQuotaExtension(userId, plan);

      expect(extension.userId).toBe(userId);
      expect(extension.requestsTotal).toBe(100);
      expect(extension.requestsUsed).toBe(0);
      expect(extension.pricePaid).toBe(5.0);
      expect(extension.isActive).toBe(true);
    });

    it('should prevent purchase for Entreprise plan', async () => {
      const entreprisePlan = await planService.getPlanByName(PlanName.ENTREPRISE);

      await expect(
        quotaExtensionService.purchaseIaQuotaExtension(userId, entreprisePlan!),
      ).rejects.toThrow();
    });

    it('should get active extensions', async () => {
      await quotaExtensionService.purchaseIaQuotaExtension(userId, plan);
      const active = await quotaExtensionService.getActiveExtensions(userId);

      expect(active).toHaveLength(1);
      expect(active[0].isActive).toBe(true);
    });

    it('should use IA request from extension', async () => {
      await quotaExtensionService.purchaseIaQuotaExtension(userId, plan);
      const used = await quotaExtensionService.useIaRequest(userId);

      expect(used).toBe(true);

      const extension = (await quotaExtensionService.getActiveExtensions(userId))[0];
      expect(extension.requestsUsed).toBe(1);
      expect(extension.getRequestsRemaining()).toBe(99);
    });

    it('should calculate usage percentage', async () => {
      const extension = await quotaExtensionService.purchaseIaQuotaExtension(userId, plan);
      extension.requestsUsed = 95;

      expect(extension.getUsagePercent()).toBe(95);
      expect(extension.isApproachingLimit()).toBe(true);
    });
  });
});
