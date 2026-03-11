// src/subscription/subscription-threshold.service.spec.ts
// Tests unitaires pour SubscriptionThresholdService
// Dépendances: Jest, mocks des services
// Comment tester: npm run test -- subscription-threshold.service.spec.ts

import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionThresholdService } from './subscription-threshold.service';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { PlanType, SubscriptionStatus } from './subscription.entity';

describe('SubscriptionThresholdService', () => {
  let service: SubscriptionThresholdService;
  let subscriptionService: jest.Mocked<SubscriptionService>;
  let trackingService: jest.Mocked<TrackingService>;

  const mockSubscription = {
    id: 1,
    userId: 1,
    planType: PlanType.PROFESSIONAL,
    status: SubscriptionStatus.ACTIVE,
    maxStaff: 70,
    maxPatients: 300,
    maxMonthlyConsultations: 1000,
    maxActiveHospitalizations: 300,
    maxMonthlySurgeries: 200,
    isActive: () => true,
  };

  beforeEach(async () => {
    const mockSubscriptionService = {
      getOrCreateDefaultSubscription: jest.fn(),
    };

    const mockTrackingService = {
      recordLimitReached: jest.fn(),
      recordPaywallView: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionThresholdService,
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

    service = module.get<SubscriptionThresholdService>(SubscriptionThresholdService);
    subscriptionService = module.get(SubscriptionService);
    trackingService = module.get(TrackingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getThreshold', () => {
    it('should return unlimited for -1 limit', () => {
      const result = service.getThreshold(-1, 100);
      
      expect(result).toEqual({
        percent: 0,
        blocked: false,
        warning: false,
        message: 'Illimité',
      });
    });

    it('should calculate correct percentage for normal usage', () => {
      const result = service.getThreshold(100, 50);
      
      expect(result).toEqual({
        percent: 50,
        blocked: false,
        warning: false,
        message: '50/100 utilisés',
      });
    });

    it('should show warning at 80%', () => {
      const result = service.getThreshold(100, 80);
      
      expect(result).toEqual({
        percent: 80,
        blocked: false,
        warning: true,
        message: 'À 80% de la limite',
      });
    });

    it('should show blocked at 100%', () => {
      const result = service.getThreshold(100, 100);
      
      expect(result).toEqual({
        percent: 100,
        blocked: true,
        warning: true,
        message: 'Limite atteinte',
      });
    });

    it('should cap percentage at 100% for over-limit usage', () => {
      const result = service.getThreshold(100, 150);
      
      expect(result).toEqual({
        percent: 100,
        blocked: true,
        warning: true,
        message: 'Limite atteinte',
      });
    });
  });

  describe('checkAndTrackThreshold', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(mockSubscription as any);
    });

    it('should track warning threshold for staff', async () => {
      const result = await service.checkAndTrackThreshold(1, 'staff', 56, 'staff_page');
      
      expect(result.percent).toBe(80);
      expect(result.warning).toBe(true);
      expect(result.blocked).toBe(false);
      
      expect(trackingService.recordLimitReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'staff',
        80,
        56,
        70,
      );
    });

    it('should track blocked threshold and paywall view', async () => {
      const result = await service.checkAndTrackThreshold(1, 'patients', 300, 'patient_create');
      
      expect(result.percent).toBe(100);
      expect(result.warning).toBe(true);
      expect(result.blocked).toBe(true);
      
      expect(trackingService.recordLimitReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'patients',
        100,
        300,
        300,
      );
      
      expect(trackingService.recordPaywallView).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'patient_create',
        'patients',
      );
    });

    it('should not track for normal usage', async () => {
      const result = await service.checkAndTrackThreshold(1, 'consultations', 500, 'consultation_list');
      
      expect(result.percent).toBe(50);
      expect(result.warning).toBe(false);
      expect(result.blocked).toBe(false);
      
      expect(trackingService.recordLimitReached).not.toHaveBeenCalled();
      expect(trackingService.recordPaywallView).not.toHaveBeenCalled();
    });

    it('should handle different limit types correctly', async () => {
      // Test hospitalizations
      await service.checkAndTrackThreshold(1, 'hospitalizations', 240, 'hospital_page');
      expect(trackingService.recordLimitReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'hospitalizations',
        80,
        240,
        300,
      );

      // Test surgeries
      await service.checkAndTrackThreshold(1, 'surgeries', 160, 'surgery_page');
      expect(trackingService.recordLimitReached).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'surgeries',
        80,
        160,
        200,
      );
    });
  });

  describe('getAllThresholds', () => {
    beforeEach(() => {
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(mockSubscription as any);
    });

    it('should return thresholds for all quota types', async () => {
      const result = await service.getAllThresholds(1);
      
      expect(result).toHaveProperty('staff');
      expect(result).toHaveProperty('patients');
      expect(result).toHaveProperty('consultations');
      expect(result).toHaveProperty('hospitalizations');
      expect(result).toHaveProperty('surgeries');
      
      // Tous les compteurs sont à 0 dans ce test
      Object.values(result).forEach(threshold => {
        expect(threshold.percent).toBe(0);
        expect(threshold.blocked).toBe(false);
        expect(threshold.warning).toBe(false);
      });
    });
  });
});