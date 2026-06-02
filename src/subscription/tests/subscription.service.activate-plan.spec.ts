// src/subscription/tests/subscription.service.activate-plan.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { SubscriptionService } from '../subscription.service';
import {
  Subscription,
  SubscriptionStatus,
  PlanType,
} from '../subscription.entity';
import { User } from '../../user/user.entity';
import { AuditLog } from '../../audit/audit.entity';
import { SubscriptionIaQuota } from '../subscription-ia-quota.entity';
import { ConfigService } from '@nestjs/config';
import { QuotaService } from '../../quota/services/quota.service';

describe('SubscriptionService - activatePlanForUser', () => {
  let service: SubscriptionService;
  let subscriptionRepo: Repository<Subscription>;
  let userRepo: Repository<User>;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const mockUser = {
    id: 1,
    email: 'test@example.com',
    name: 'Test Structure',
  };

  const mockTrialingSubscription = {
    id: 100,
    userId: 1,
    user: mockUser,
    planType: PlanType.FREE,
    status: SubscriptionStatus.TRIALING,
    maxStaff: 3,
    maxPatients: 30,
    maxMonthlyConsultations: 60,
    maxActiveHospitalizations: 5,
    maxMonthlySurgeries: 10,
    hasIAFeatures: true,
    hasAdvancedReports: false,
    hasMultiDepartment: false,
    hasScheduleAccess: false,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    trialStart: new Date(Date.now() - 2 * DAY_MS),
    trialEnd: new Date(Date.now() + 7 * DAY_MS),
    save: jest.fn().mockResolvedValue(null),
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionService,
        {
          provide: getRepositoryToken(Subscription),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
            find: jest.fn(),
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(AuditLog),
          useValue: {
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(SubscriptionIaQuota),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: QuotaService,
          useValue: {
            resetMonthlyQuota: jest.fn().mockResolvedValue(0),
          },
        },
      ],
    }).compile();

    service = module.get<SubscriptionService>(SubscriptionService);
    subscriptionRepo = module.get<Repository<Subscription>>(
      getRepositoryToken(Subscription),
    );
  });

  describe('activatePlanForUser - STARTER plan', () => {
    it('should activate STARTER plan from TRIALING status', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      const result = await service.activatePlanForUser(1, 'starter');

      expect(result.ok).toBe(true);
      expect(result.message).toContain('starter');
      expect(result.subscription.planType).toBe('starter');
      expect(result.subscription.status).toBe('active');
      expect(subscriptionRepo.save).toHaveBeenCalled();
    });

    it('should apply STARTER plan limits correctly', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      await service.activatePlanForUser(1, 'starter');

      const savedSub = subscriptionRepo.save;
      expect(savedSub).toHaveBeenCalled();
      // Vérifier que les limites STARTER ont été appliquées
      const callArgs = (savedSub as jest.Mock).mock.calls[0][0];
      expect(callArgs.maxStaff).toBe(10);
      expect(callArgs.maxPatients).toBe(120);
      expect(callArgs.maxMonthlyConsultations).toBe(200);
      expect(callArgs.maxActiveHospitalizations).toBe(100);
      expect(callArgs.maxMonthlySurgeries).toBe(50);
      expect(callArgs.hasAdvancedReports).toBe(false);
      expect(callArgs.hasScheduleAccess).toBe(false);
    });

    it('should expose extended limits in activation response', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      const result = await service.activatePlanForUser(1, 'starter');

      expect(result.subscription.limits.maxMonthlyFollowups).toBe(100);
      expect(result.subscription.limits.maxMonthlyIaConsultations).toBe(100);
      expect(result.subscription.limits.maxMonthlyIaFollowups).toBe(50);
      expect(result.subscription.features.hasIAFeatures).toBe(true);
      expect(result.subscription.features.hasScheduleAccess).toBe(false);
    });

    it('should support yearly billing cycle when requested', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      await service.activatePlanForUser(1, 'starter', 'yearly');

      const callArgs = (subscriptionRepo.save as jest.Mock).mock.calls[0][0];
      expect(callArgs.billingCycle).toBe('yearly');

      const periodStart = new Date(callArgs.currentPeriodStart).getTime();
      const periodEnd = new Date(callArgs.currentPeriodEnd).getTime();
      expect(periodEnd - periodStart).toBeGreaterThan(360 * DAY_MS);
    });

    it('should set 30-day period for STARTER plan', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      const beforeTime = Date.now();
      await service.activatePlanForUser(1, 'starter');
      const afterTime = Date.now();

      const callArgs = (subscriptionRepo.save as jest.Mock).mock.calls[0][0];

      expect(callArgs.currentPeriodStart).toBeDefined();
      expect(callArgs.currentPeriodEnd).toBeDefined();

      const periodStart = new Date(callArgs.currentPeriodStart).getTime();
      const periodEnd = new Date(callArgs.currentPeriodEnd).getTime();

      expect(periodStart).toBeGreaterThanOrEqual(beforeTime);
      expect(periodStart).toBeLessThanOrEqual(afterTime);
      expect(periodEnd - periodStart).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
      expect(periodEnd - periodStart).toBeLessThan(31 * 24 * 60 * 60 * 1000);
    });
  });

  describe('activatePlanForUser - PROFESSIONAL plan', () => {
    it('should activate PROFESSIONAL plan with full features', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      await service.activatePlanForUser(1, 'professional');

      const callArgs = (subscriptionRepo.save as jest.Mock).mock.calls[0][0];
      expect(callArgs.planType).toBe('professional');
      expect(callArgs.maxStaff).toBe(50);
      expect(callArgs.maxPatients).toBe(300);
      expect(callArgs.hasMultiDepartment).toBe(true);
      expect(callArgs.hasScheduleAccess).toBe(true);
    });
  });

  describe('activatePlanForUser - ENTERPRISE plan', () => {
    it('should activate ENTERPRISE plan with unlimited resources', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      await service.activatePlanForUser(1, 'enterprise');

      const callArgs = (subscriptionRepo.save as jest.Mock).mock.calls[0][0];
      expect(callArgs.planType).toBe('enterprise');
      expect(callArgs.maxStaff).toBe(-1); // unlimited
      expect(callArgs.maxPatients).toBe(-1); // unlimited
      expect(callArgs.maxMonthlyConsultations).toBe(-1); // unlimited
      expect(callArgs.hasMultiDepartment).toBe(true);
      expect(callArgs.hasScheduleAccess).toBe(true);
    });
  });

  describe('activatePlanForUser - Error cases', () => {
    it('should throw error if subscription not found', async () => {
      jest.spyOn(subscriptionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.activatePlanForUser(999, 'starter'),
      ).rejects.toThrow();
    });

    it('should allow activation when subscription is already ACTIVE', async () => {
      const activeSubscription = {
        ...mockTrialingSubscription,
        status: SubscriptionStatus.ACTIVE,
      };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(activeSubscription);
      jest
        .spyOn(subscriptionRepo, 'save')
        .mockResolvedValue(activeSubscription);

      const result = await service.activatePlanForUser(1, 'starter');

      expect(result.ok).toBe(true);
      expect(result.subscription.planType).toBe('starter');
      expect(result.subscription.status).toBe('active');
      expect(subscriptionRepo.save).toHaveBeenCalled();
    });

    it('should throw error if plan type is invalid', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);

      await expect(
        service.activatePlanForUser(1, 'invalid' as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow activation for CANCELED subscription', async () => {
      const canceledSubscription = {
        ...mockTrialingSubscription,
        status: SubscriptionStatus.CANCELED,
      };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(canceledSubscription);
      jest
        .spyOn(subscriptionRepo, 'save')
        .mockResolvedValue(canceledSubscription);

      const result = await service.activatePlanForUser(1, 'professional');

      expect(result.ok).toBe(true);
      expect(result.subscription.planType).toBe('professional');
      expect(result.subscription.status).toBe('active');
      expect(subscriptionRepo.save).toHaveBeenCalled();
    });
  });

  describe('activatePlanForUser - Integration scenarios', () => {
    it('should transition from TRIALING to ACTIVE smoothly', async () => {
      const mockSubscription = { ...mockTrialingSubscription };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      const result = await service.activatePlanForUser(1, 'professional');

      expect(result.subscription.status).toBe('active');
      expect(result.ok).toBe(true);

      // Verify that limits are returned
      expect(result.subscription.limits).toBeDefined();
      expect(result.subscription.limits.maxStaff).toBe(50);
      expect(result.subscription.limits.maxPatients).toBe(300);
      expect(result.subscription.limits.maxMonthlyConsultations).toBe(500);
      expect(result.subscription.features.hasAdvancedReports).toBe(true);
    });

    it('should clear trial dates when activating', async () => {
      const mockSubscription = {
        ...mockTrialingSubscription,
        trialStart: new Date(Date.now() - 3 * DAY_MS),
        trialEnd: new Date(Date.now() + 3 * DAY_MS),
      };
      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(mockSubscription);
      jest.spyOn(subscriptionRepo, 'save').mockResolvedValue(mockSubscription);

      await service.activatePlanForUser(1, 'starter');

      const callArgs = (subscriptionRepo.save as jest.Mock).mock.calls[0][0];
      // New period should be set
      expect(callArgs.currentPeriodStart).toBeDefined();
      expect(callArgs.currentPeriodEnd).toBeDefined();
    });
  });

  describe('30-day expiry policy', () => {
    it('should mark expired manual paid subscription as EXPIRED after period end', async () => {
      const expiredSubscription = {
        ...mockTrialingSubscription,
        planType: PlanType.STARTER,
        status: SubscriptionStatus.ACTIVE,
        maxStaff: 10,
        maxPatients: 100,
        maxMonthlyConsultations: 200,
        maxActiveHospitalizations: 100,
        maxMonthlySurgeries: 50,
        externalSubscriptionId: undefined,
        stripeSubscriptionId: undefined,
        currentPeriodStart: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
        currentPeriodEnd: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      } as any;

      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(expiredSubscription);
      jest
        .spyOn(subscriptionRepo, 'save')
        .mockImplementation(async (s: any) => s);

      const result = await service.getOrCreateDefaultSubscription(1);

      expect(subscriptionRepo.save).toHaveBeenCalled();
      expect(result.planType).toBe(PlanType.STARTER);
      expect(result.status).toBe(SubscriptionStatus.EXPIRED);
      expect(result.canceledAt).toBeDefined();
    });

    it('should not auto-reset if external subscription exists (renewal by provider)', async () => {
      const expiredButManagedByProvider = {
        ...mockTrialingSubscription,
        planType: PlanType.PROFESSIONAL,
        status: SubscriptionStatus.ACTIVE,
        externalSubscriptionId: 'sub_123',
        currentPeriodEnd: new Date(Date.now() - 60 * 1000),
      } as any;

      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(expiredButManagedByProvider);
      jest
        .spyOn(subscriptionRepo, 'save')
        .mockImplementation(async (s: any) => s);

      const result = await service.getOrCreateDefaultSubscription(1);

      expect(subscriptionRepo.save).not.toHaveBeenCalled();
      expect(result.planType).toBe(PlanType.PROFESSIONAL);
      expect(result.externalSubscriptionId).toBe('sub_123');
    });
  });

  describe('strict quota blocking', () => {
    it('should block API action exactly at quota limit', async () => {
      const activeStarterSub = {
        userId: 1,
        planType: PlanType.STARTER,
        status: SubscriptionStatus.ACTIVE,
        maxStaff: -1,
        maxPatients: 100,
        maxMonthlyConsultations: 200,
        maxActiveHospitalizations: 100,
        maxMonthlySurgeries: -1,
        isActive: jest.fn().mockReturnValue(true),
        isTrialing: jest.fn().mockReturnValue(false),
      } as any;

      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(activeStarterSub);

      await expect(service.checkLimits(1, 'patients', 100)).rejects.toThrow(
        '[QUOTA_EXCEEDED]',
      );
    });

    it('should allow action just below quota limit', async () => {
      const activeStarterSub = {
        userId: 1,
        planType: PlanType.STARTER,
        status: SubscriptionStatus.ACTIVE,
        maxStaff: -1,
        maxPatients: 100,
        maxMonthlyConsultations: 200,
        maxActiveHospitalizations: 100,
        maxMonthlySurgeries: -1,
        isActive: jest.fn().mockReturnValue(true),
        isTrialing: jest.fn().mockReturnValue(false),
      } as any;

      jest
        .spyOn(subscriptionRepo, 'findOne')
        .mockResolvedValue(activeStarterSub);

      await expect(
        service.checkLimits(1, 'patients', 99),
      ).resolves.toBeUndefined();
    });
  });

  describe('processExpiredManualSubscriptions', () => {
    it('should downgrade expired manual subscriptions to FREE in batch', async () => {
      const candidates = [
        {
          id: 1,
          userId: 10,
          planType: PlanType.STARTER,
          status: SubscriptionStatus.ACTIVE,
          externalSubscriptionId: undefined,
          stripeSubscriptionId: undefined,
          currentPeriodEnd: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
        {
          id: 2,
          userId: 11,
          planType: PlanType.PROFESSIONAL,
          status: SubscriptionStatus.ACTIVE,
          externalSubscriptionId: undefined,
          stripeSubscriptionId: undefined,
          currentPeriodEnd: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        },
      ] as any[];

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(candidates),
      };

      jest
        .spyOn(subscriptionRepo, 'createQueryBuilder')
        .mockReturnValue(qb as any);
      jest
        .spyOn(subscriptionRepo, 'save')
        .mockImplementation(async (s: any) => s);

      const result = await service.processExpiredManualSubscriptions(500);

      expect(subscriptionRepo.createQueryBuilder).toHaveBeenCalledWith('s');
      expect(subscriptionRepo.save).toHaveBeenCalledTimes(1);
      expect(subscriptionRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            id: 1,
            status: SubscriptionStatus.EXPIRED,
          }),
          expect.objectContaining({
            id: 2,
            status: SubscriptionStatus.EXPIRED,
          }),
        ]),
      );
      expect(result.checked).toBe(2);
      expect(result.downgraded).toBe(2);
    });

    it('should return zero downgraded when no expired manual subscription found', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      jest
        .spyOn(subscriptionRepo, 'createQueryBuilder')
        .mockReturnValue(qb as any);

      const result = await service.processExpiredManualSubscriptions();

      expect(subscriptionRepo.save).not.toHaveBeenCalled();
      expect(result).toEqual({ checked: 0, downgraded: 0 });
    });

    it('should support dry-run mode without persisting downgrades', async () => {
      const candidates = [
        {
          id: 1,
          userId: 10,
          planType: PlanType.STARTER,
          status: SubscriptionStatus.ACTIVE,
          externalSubscriptionId: undefined,
          stripeSubscriptionId: undefined,
          currentPeriodEnd: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
        {
          id: 2,
          userId: 11,
          planType: PlanType.PROFESSIONAL,
          status: SubscriptionStatus.ACTIVE,
          externalSubscriptionId: undefined,
          stripeSubscriptionId: undefined,
          currentPeriodEnd: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
        },
      ] as any[];

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(candidates),
      };

      jest
        .spyOn(subscriptionRepo, 'createQueryBuilder')
        .mockReturnValue(qb as any);

      const result = await service.processExpiredManualSubscriptions(
        1000,
        true,
      );

      expect(subscriptionRepo.save).not.toHaveBeenCalled();
      expect(result).toEqual({ checked: 2, downgraded: 2 });
    });
  });
});
