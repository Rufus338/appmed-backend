// src/subscription/subscription-ia-quota.service.spec.ts
// Tests unitaires pour SubscriptionIaQuotaService
// Dépendances: Jest, TypeORM mocks
// Comment tester: npm run test -- subscription-ia-quota.service.spec.ts

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ForbiddenException } from '@nestjs/common';
import { SubscriptionIaQuotaService } from './subscription-ia-quota.service';
import { SubscriptionIaQuota } from './subscription-ia-quota.entity';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { QuotaService } from '../quota/services/quota.service';
import { PlanType, SubscriptionStatus } from './subscription.entity';

describe('SubscriptionIaQuotaService', () => {
  let service: SubscriptionIaQuotaService;
  let quotaRepo: jest.Mocked<Repository<SubscriptionIaQuota>>;
  let subscriptionService: jest.Mocked<SubscriptionService>;
  let trackingService: jest.Mocked<TrackingService>;

  const mockSubscription = {
    id: 1,
    userId: 1,
    planType: PlanType.PROFESSIONAL,
    status: SubscriptionStatus.ACTIVE,
    isActive: () => true,
  };

  const mockQuotaRecord = {
    id: 1,
    userId: 1,
    periodMonth: '2024-01',
    usedCalls: 50,
    quotaLimit: 300,
    isQuotaExceeded: () => false,
    isApproachingLimit: () => false,
    getUsagePercent: () => 25,
  };
  const createMockQuotaRecord = (
    overrides: Partial<typeof mockQuotaRecord> = {},
  ) => ({
    ...mockQuotaRecord,
    ...overrides,
  });

  beforeEach(async () => {
    const mockQuotaRepo = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    };

    const mockSubscriptionService = {
      getOrCreateDefaultSubscription: jest.fn(),
      isQuotaExemptForLegacyUser: jest.fn().mockResolvedValue(false),
    };

    const mockTrackingService = {
      recordIaQuotaReached: jest.fn(),
      recordLimitReached: jest.fn(),
    };

    const mockQuotaService = {
      incrementUsage: jest.fn(),
      getQuotaState: jest.fn(),
      resetMonthlyQuota: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionIaQuotaService,
        {
          provide: getRepositoryToken(SubscriptionIaQuota),
          useValue: mockQuotaRepo,
        },
        {
          provide: SubscriptionService,
          useValue: mockSubscriptionService,
        },
        {
          provide: TrackingService,
          useValue: mockTrackingService,
        },
        {
          provide: QuotaService,
          useValue: mockQuotaService,
        },
      ],
    }).compile();

    service = module.get<SubscriptionIaQuotaService>(
      SubscriptionIaQuotaService,
    );
    quotaRepo = module.get(getRepositoryToken(SubscriptionIaQuota));
    subscriptionService = module.get(SubscriptionService);
    trackingService = module.get(TrackingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('incrementAndCheck', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        mockSubscription as any,
      );
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(false);
    });

    it('should create new quota record for first call', async () => {
      quotaRepo.findOne.mockResolvedValue(null);
      quotaRepo.create.mockImplementation(() => createMockQuotaRecord() as any);
      quotaRepo.save.mockResolvedValue({
        ...mockQuotaRecord,
        usedCalls: 1,
      } as any);

      const result = await service.incrementAndCheck(1);

      expect(quotaRepo.create).toHaveBeenCalledWith({
        userId: 1,
        periodMonth: expect.stringMatching(/^\d{4}-\d{2}$/),
        quotaType: 'consultation',
        usedCalls: 0,
        quotaLimit: 300, // Professional plan
      });

      expect(quotaRepo.save).toHaveBeenCalled();
      expect(result.usedCalls).toBe(1);
    });

    it('should increment existing quota record', async () => {
      const existingRecord = createMockQuotaRecord({ usedCalls: 50 });
      quotaRepo.findOne.mockResolvedValue(existingRecord as any);
      quotaRepo.save.mockResolvedValue({
        ...existingRecord,
        usedCalls: 51,
      } as any);

      const result = await service.incrementAndCheck(1);

      expect(result.usedCalls).toBe(51);
      expect(quotaRepo.save).toHaveBeenCalledWith({
        ...existingRecord,
        usedCalls: 51,
        quotaLimit: 300,
      });
    });

    it('should throw ForbiddenException when quota exceeded', async () => {
      const exceededRecord = createMockQuotaRecord({
        usedCalls: 200,
        quotaLimit: 300,
        isQuotaExceeded: () => true,
      });
      quotaRepo.findOne.mockResolvedValue(exceededRecord as any);

      await expect(service.incrementAndCheck(1)).rejects.toThrow(
        ForbiddenException,
      );

      expect(trackingService.recordIaQuotaReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        200,
        300,
      );
      expect(quotaRepo.save).not.toHaveBeenCalled();
    });

    it('should handle unlimited quota for Enterprise plan', async () => {
      const enterpriseSubscription = {
        ...mockSubscription,
        planType: PlanType.ENTERPRISE,
      };
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        enterpriseSubscription as any,
      );

      quotaRepo.findOne.mockResolvedValue(null);
      quotaRepo.create.mockReturnValue({
        ...mockQuotaRecord,
        quotaLimit: -1,
      } as any);
      quotaRepo.save.mockResolvedValue({
        ...mockQuotaRecord,
        quotaLimit: -1,
        usedCalls: 1,
      } as any);

      const result = await service.incrementAndCheck(1);

      expect(result.quotaLimit).toBe(-1);
      expect(quotaRepo.create).toHaveBeenCalledWith({
        userId: 1,
        periodMonth: expect.stringMatching(/^\d{4}-\d{2}$/),
        quotaType: 'consultation',
        usedCalls: 0,
        quotaLimit: -1,
      });
    });

    it('should track approaching limit', async () => {
      const approachingRecord = createMockQuotaRecord({
        usedCalls: 159,
        quotaLimit: 300,
        isQuotaExceeded: () => false,
        isApproachingLimit: () => true,
        getUsagePercent: () => 80,
      });
      quotaRepo.findOne.mockResolvedValue(approachingRecord as any);
      quotaRepo.save.mockResolvedValue({
        ...approachingRecord,
        usedCalls: 160,
      } as any);

      await service.incrementAndCheck(1);

      expect(trackingService.recordLimitReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'ia',
        80,
        160,
        300,
      );
    });

    it('should bypass IA quota counting for legacy users', async () => {
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(true);
      quotaRepo.create.mockImplementation((payload: any) => payload as any);

      const result = await service.incrementAndCheck(1, 'followup');

      expect(quotaRepo.findOne).not.toHaveBeenCalled();
      expect(quotaRepo.save).not.toHaveBeenCalled();
      expect(result.quotaType).toBe('followup');
      expect(result.quotaLimit).toBe(-1);
      expect(result.usedCalls).toBe(0);
    });
  });

  describe('canMakeIaCall', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        mockSubscription as any,
      );
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(false);
    });

    it('should return true for unlimited plan', async () => {
      const enterpriseSubscription = {
        ...mockSubscription,
        planType: PlanType.ENTERPRISE,
      };
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        enterpriseSubscription as any,
      );

      const result = await service.canMakeIaCall(1);
      expect(result).toBe(true);
    });

    it('should return true when no quota record exists', async () => {
      quotaRepo.findOne.mockResolvedValue(null);

      const result = await service.canMakeIaCall(1);
      expect(result).toBe(true);
    });

    it('should return false when quota exceeded', async () => {
      const exceededRecord = createMockQuotaRecord({
        isQuotaExceeded: () => true,
      });
      quotaRepo.findOne.mockResolvedValue(exceededRecord as any);

      const result = await service.canMakeIaCall(1);
      expect(result).toBe(false);
    });

    it('should return true when quota not exceeded', async () => {
      quotaRepo.findOne.mockResolvedValue(createMockQuotaRecord() as any);

      const result = await service.canMakeIaCall(1);
      expect(result).toBe(true);
    });

    it('should return true for legacy users even with quota record', async () => {
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(true);
      quotaRepo.findOne.mockResolvedValue(
        createMockQuotaRecord({ isQuotaExceeded: () => true }) as any,
      );

      const result = await service.canMakeIaCall(1);
      expect(result).toBe(true);
      expect(quotaRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('getQuotaInfo', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        mockSubscription as any,
      );
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(false);
    });

    it('should return quota info for existing record', async () => {
      const quotaRecord = createMockQuotaRecord();
      quotaRepo.findOne.mockResolvedValue(quotaRecord as any);

      const result = await service.getQuotaInfo(1);

      expect(result).toEqual({
        quotaType: 'consultation',
        usedCalls: 50,
        quotaLimit: 300,
        remainingCalls: 250,
        usagePercent: 17,
        isApproachingLimit: false,
        isQuotaExceeded: false,
      });
    });

    it('should return default values for no record', async () => {
      quotaRepo.findOne.mockResolvedValue(null);

      const result = await service.getQuotaInfo(1);

      expect(result).toEqual({
        quotaType: 'consultation',
        usedCalls: 0,
        quotaLimit: 300,
        remainingCalls: 300,
        usagePercent: 0,
        isApproachingLimit: false,
        isQuotaExceeded: false,
      });
    });

    it('should handle unlimited quota', async () => {
      const enterpriseSubscription = {
        ...mockSubscription,
        planType: PlanType.ENTERPRISE,
      };
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        enterpriseSubscription as any,
      );

      const unlimitedRecord = createMockQuotaRecord({
        quotaLimit: -1,
        isQuotaExceeded: () => false,
      });
      quotaRepo.findOne.mockResolvedValue(unlimitedRecord as any);

      const result = await service.getQuotaInfo(1);

      expect(result.quotaLimit).toBe(-1);
      expect(result.remainingCalls).toBe(-1);
      expect(result.usagePercent).toBe(0);
    });

    it('should return unlimited info for legacy users', async () => {
      subscriptionService.isQuotaExemptForLegacyUser.mockResolvedValue(true);

      const result = await service.getQuotaInfo(1, 'consultation');

      expect(result).toEqual({
        quotaType: 'consultation',
        usedCalls: 0,
        quotaLimit: -1,
        remainingCalls: -1,
        usagePercent: 0,
        isApproachingLimit: false,
        isQuotaExceeded: false,
      });
      expect(quotaRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('getQuotaLimitForPlan', () => {
    it('should return correct limits for each plan', () => {
      expect(service.getQuotaLimitForPlan(PlanType.FREE)).toBe(10);
      expect(service.getQuotaLimitForPlan(PlanType.STARTER)).toBe(100);
      expect(service.getQuotaLimitForPlan(PlanType.PROFESSIONAL)).toBe(300);
      expect(service.getQuotaLimitForPlan(PlanType.ENTERPRISE)).toBe(-1);
    });
  });

  describe('resetQuota', () => {
    it('should delete quota record for specified period', async () => {
      await service.resetQuota(1, undefined, '2024-01');

      expect(quotaRepo.delete).toHaveBeenCalledWith({
        userId: 1,
        periodMonth: '2024-01',
      });
    });

    it('should use current period if not specified', async () => {
      await service.resetQuota(1);

      expect(quotaRepo.delete).toHaveBeenCalledWith({
        userId: 1,
        periodMonth: expect.stringMatching(/^\d{4}-\d{2}$/),
      });
    });
  });
});
