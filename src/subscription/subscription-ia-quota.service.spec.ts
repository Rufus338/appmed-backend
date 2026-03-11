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
    quotaLimit: 200,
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
    };

    const mockTrackingService = {
      recordIaQuotaReached: jest.fn(),
      recordLimitReached: jest.fn(),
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
        usedCalls: 0,
        quotaLimit: 200, // Professional plan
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
        quotaLimit: 200,
      });
    });

    it('should throw ForbiddenException when quota exceeded', async () => {
      const exceededRecord = createMockQuotaRecord({
        usedCalls: 200,
        quotaLimit: 200,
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
        200,
      );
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
        usedCalls: 0,
        quotaLimit: -1,
      });
    });

    it('should track approaching limit', async () => {
      const approachingRecord = createMockQuotaRecord({
        usedCalls: 159,
        quotaLimit: 200,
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
        200,
      );
    });
  });

  describe('canMakeIaCall', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        mockSubscription as any,
      );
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
  });

  describe('getQuotaInfo', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        mockSubscription as any,
      );
    });

    it('should return quota info for existing record', async () => {
      const quotaRecord = createMockQuotaRecord();
      quotaRepo.findOne.mockResolvedValue(quotaRecord as any);

      const result = await service.getQuotaInfo(1);

      expect(result).toEqual({
        usedCalls: 50,
        quotaLimit: 200,
        remainingCalls: 150,
        usagePercent: 25,
        isApproachingLimit: false,
        isQuotaExceeded: false,
      });
    });

    it('should return default values for no record', async () => {
      quotaRepo.findOne.mockResolvedValue(null);

      const result = await service.getQuotaInfo(1);

      expect(result).toEqual({
        usedCalls: 0,
        quotaLimit: 200,
        remainingCalls: 200,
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
  });

  describe('getQuotaLimitForPlan', () => {
    it('should return correct limits for each plan', () => {
      expect(service.getQuotaLimitForPlan(PlanType.FREE)).toBe(10);
      expect(service.getQuotaLimitForPlan(PlanType.STARTER)).toBe(50);
      expect(service.getQuotaLimitForPlan(PlanType.PROFESSIONAL)).toBe(200);
      expect(service.getQuotaLimitForPlan(PlanType.ENTERPRISE)).toBe(-1);
    });
  });

  describe('resetQuota', () => {
    it('should delete quota record for specified period', async () => {
      await service.resetQuota(1, '2024-01');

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
