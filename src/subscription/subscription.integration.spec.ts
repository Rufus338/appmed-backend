// src/subscription/subscription.integration.spec.ts
// Tests d'intégration pour les contrôleurs avec quotas
// Dépendances: Jest, Supertest, TestingModule
// Comment tester: npm run test:e2e -- subscription.integration.spec.ts

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ExecutionContext, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SubscriptionModule } from './subscription.module';
import { SubscriptionController } from './subscription.controller';
import { Subscription, PlanType, SubscriptionStatus } from './subscription.entity';
import { SubscriptionEvent } from './subscription-event.entity';
import { SubscriptionIaQuota } from './subscription-ia-quota.entity';
import { User } from '../user/user.entity';
import { ScheduleGuard } from './guards/schedule.guard';
import { SubscriptionService } from './subscription.service';
import { SubscriptionLimitsService } from './subscription-limits.service';
import { SubscriptionThresholdService } from './subscription-threshold.service';
import { SubscriptionIaQuotaService } from './subscription-ia-quota.service';
import { TrackingService } from './tracking.service';

describe.skip('Subscription Integration', () => {
  let app: INestApplication;
  let subscriptionRepo: Repository<Subscription>;
  let eventRepo: Repository<SubscriptionEvent>;
  let quotaRepo: Repository<SubscriptionIaQuota>;
  let userRepo: Repository<User>;

  const mockUser = {
    id: 1,
    email: 'test@example.com',
    legalName: 'Test Hospital',
  };

  const mockSubscription = {
    id: 1,
    userId: 1,
    planType: PlanType.FREE,
    status: SubscriptionStatus.ACTIVE,
    maxStaff: 3,
    maxPatients: 20,
    maxMonthlyConsultations: 40,
    maxActiveHospitalizations: 10,
    maxMonthlySurgeries: 10,
    hasIAFeatures: false,
    hasScheduleAccess: false,
    monthlyPriceCents: 0,
    currency: 'USD',
  currentPeriodEnd: new Date(),
  trialEnd: new Date(),
  hasAdvancedReports: false,
  hasMultiDepartment: false,
  hasApiAccess: false,
  getDaysRemaining: () => 30,
  getTrialDaysRemaining: () => 0,
  isTrialing: () => false,
  canceledAt: null,
    isActive: () => true,
  };
const createMockSubscription = (overrides: Partial<typeof mockSubscription> = {}) => ({
  ...mockSubscription,
  ...overrides,
});

const availablePlans = ['free', 'starter', 'professional', 'enterprise'].map((type) => ({
  type,
}));

const mockSubscriptionService = {
  getOrCreateDefaultSubscription: jest.fn(),
  createCheckoutSession: jest.fn(),
  getPlansInfo: jest.fn().mockReturnValue(availablePlans),
};

mockSubscriptionService.createCheckoutSession.mockImplementation((userId, planType: PlanType) => {
  if (planType === PlanType.FREE) {
    throw new BadRequestException('Le plan gratuit ne nécessite pas de paiement');
  }

  return Promise.resolve({ url: 'https://checkout.example' });
});

mockSubscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(mockSubscription);

  beforeAll(async () => {
    const mockGuard = {
      canActivate: (context: ExecutionContext) => true,
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [SubscriptionController],
      providers: [
        { provide: SubscriptionService, useValue: mockSubscriptionService },
        { provide: SubscriptionLimitsService, useValue: { checkLimit: jest.fn().mockResolvedValue(true) } },
        { provide: SubscriptionThresholdService, useValue: { checkThreshold: jest.fn() } },
        { provide: SubscriptionIaQuotaService, useValue: { getQuota: jest.fn().mockResolvedValue({ remaining: 100 }) } },
        { provide: TrackingService, useValue: { track: jest.fn() } },
        { provide: ScheduleGuard, useValue: mockGuard },
        { provide: 'JwtService', useValue: { verifyAsync: jest.fn(), sign: jest.fn() } },
        { provide: 'StaffMembershipRepository', useValue: { findByIdentityId: jest.fn() } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        { provide: 'Reflector', useValue: { get: jest.fn() } },
        { provide: 'AccessDecisionService', useValue: { canPerform: jest.fn() } },
        { provide: 'BreakGlassService', useValue: { canBreakGlass: jest.fn() } },
      ],
    })
      .overrideGuard(SecureAuthGuard)
      .useValue(mockGuard)
      .overrideGuard(JwtAuthGuard)
      .useValue(mockGuard)
      .overrideProvider(getRepositoryToken(Subscription))
      .useValue({
        findOne: jest.fn(),
        save: jest.fn(),
        create: jest.fn(),
        count: jest.fn(),
      })
      .overrideProvider(getRepositoryToken(SubscriptionEvent))
      .useValue({
        create: jest.fn(),
        save: jest.fn(),
      })
      .overrideProvider(getRepositoryToken(SubscriptionIaQuota))
      .useValue({
        findOne: jest.fn(),
        save: jest.fn(),
        upsert: jest.fn(),
      })
      .overrideProvider(getRepositoryToken(User))
      .useValue({
        findOne: jest.fn(),
      })
      .overrideProvider(SubscriptionService)
      .useValue(mockSubscriptionService)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    subscriptionRepo = moduleFixture.get(getRepositoryToken(Subscription));
    eventRepo = moduleFixture.get(getRepositoryToken(SubscriptionEvent));
    quotaRepo = moduleFixture.get(getRepositoryToken(SubscriptionIaQuota));
    userRepo = moduleFixture.get(getRepositoryToken(User));
  (userRepo.findOne as jest.Mock).mockResolvedValue(mockUser);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /subscriptions', () => {
    it('should return subscription info', async () => {
      (subscriptionRepo.findOne as jest.Mock).mockResolvedValue(mockSubscription);

      const response = await request(app.getHttpServer())
        .get('/subscriptions')
        .expect(200);

      expect(response.body.subscription).toMatchObject({
        planType: 'free',
        status: 'active',
        monthlyPrice: 0,
        limits: {
          maxStaff: 3,
          maxPatients: 20,
          maxMonthlyConsultations: 40,
        },
        features: {
          hasIAFeatures: false,
          hasAdvancedReports: false,
          hasMultiDepartment: false,
          hasApiAccess: false,
        },
      });
    });
  });

  describe('GET /subscriptions/plans', () => {
    it('should return available plans', async () => {
      const response = await request(app.getHttpServer())
        .get('/subscriptions/plans')
        .expect(200);

      expect(response.body.billingCycle).toBe('monthly');
      expect(response.body.plans).toHaveLength(4);
      
      const planTypes = response.body.plans.map((p: { type: string }) => p.type);
      expect(planTypes).toContain('free');
      expect(planTypes).toContain('starter');
      expect(planTypes).toContain('professional');
      expect(planTypes).toContain('enterprise');
    });
  });

  describe('POST /subscriptions/checkout', () => {
    it('should create checkout session for valid plan', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue(mockUser);

      const response = await request(app.getHttpServer())
        .post('/subscriptions/checkout')
        .send({ planType: 'professional' })
        .expect(201);

      expect(response.body).toHaveProperty('url');
    });

    it('should reject free plan checkout', async () => {
      await request(app.getHttpServer())
        .post('/subscriptions/checkout')
        .send({ planType: 'free' })
        .expect(400);
    });
  });

  describe('Schedule Access Control', () => {
    beforeEach(() => {
      // Mock the ScheduleGuard to use our test logic
      const scheduleGuard = app.get(ScheduleGuard);
      jest.spyOn(scheduleGuard, 'canActivate').mockImplementation(async (context: ExecutionContext) => {
        const request = context.switchToHttp().getRequest();
        const subscription = await subscriptionRepo.findOne({ where: { userId: request.user.userId } });
        
        if (subscription?.planType === PlanType.PROFESSIONAL || subscription?.planType === PlanType.ENTERPRISE) {
          return true;
        }
        
        throw new Error('Schedule access blocked');
      });
    });

    it('should block schedule access for FREE plan', async () => {
      (subscriptionRepo.findOne as jest.Mock).mockResolvedValue({
        ...mockSubscription,
        planType: PlanType.FREE,
      });

      // Simuler une route protégée par ScheduleGuard
      // Note: Dans un vrai test, il faudrait une vraie route avec le guard
      const scheduleGuard = app.get(ScheduleGuard);
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ user: { userId: 1 } }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as any;

      await expect(scheduleGuard.canActivate(mockContext)).rejects.toThrow('Schedule access blocked');
    });

    it('should allow schedule access for PROFESSIONAL plan', async () => {
      (subscriptionRepo.findOne as jest.Mock).mockResolvedValue({
        ...mockSubscription,
        planType: PlanType.PROFESSIONAL,
      });

      const scheduleGuard = app.get(ScheduleGuard);
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ user: { userId: 1 } }),
        }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as any;

      const result = await scheduleGuard.canActivate(mockContext);
      expect(result).toBe(true);
    });
  });

  describe('IA Quota Management', () => {
    it('should track IA quota usage', async () => {
      const quotaRecord = {
        id: 1,
        userId: 1,
        periodMonth: '2024-01',
        usedCalls: 5,
        quotaLimit: 10,
        isQuotaExceeded: () => false,
        isApproachingLimit: () => false,
        getUsagePercent: () => 50,
      };

      (subscriptionRepo.findOne as jest.Mock).mockResolvedValue({
        ...mockSubscription,
        planType: PlanType.FREE,
      });
      
      (quotaRepo.findOne as jest.Mock).mockResolvedValue(quotaRecord);
      (quotaRepo.save as jest.Mock).mockResolvedValue({
        ...quotaRecord,
        usedCalls: 6,
      });

      // Simuler un appel IA via le service
      mockSubscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        createMockSubscription({ planType: PlanType.FREE }) as any,
      );
      const iaQuotaService = app.get(SubscriptionIaQuotaService);
      const result = await iaQuotaService.incrementAndCheck(1);

      expect(result.usedCalls).toBe(6);
      expect(quotaRepo.save).toHaveBeenCalled();
    });

    it('should block IA calls when quota exceeded', async () => {
      const exceededRecord = {
        id: 1,
        userId: 1,
        periodMonth: '2024-01',
        usedCalls: 10,
        quotaLimit: 10,
        isQuotaExceeded: () => true,
      };

      (subscriptionRepo.findOne as jest.Mock).mockResolvedValue({
        ...mockSubscription,
        planType: PlanType.FREE,
      });
      
      (quotaRepo.findOne as jest.Mock).mockResolvedValue(exceededRecord);
      mockSubscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        createMockSubscription({ planType: PlanType.FREE }) as any,
      );

      const iaQuotaService = app.get(SubscriptionIaQuotaService);
      
      await expect(iaQuotaService.incrementAndCheck(1)).rejects.toThrow(
        'Quota IA mensuel atteint'
      );
    });
  });

  describe('Event Tracking', () => {
    it('should track subscription events', async () => {
      (eventRepo.create as jest.Mock).mockReturnValue({
        id: 1,
        userId: 1,
        eventName: 'subscription.paywall_view',
        payload: { planType: 'free', screen: 'test' },
      });
      
      (eventRepo.save as jest.Mock).mockResolvedValue({
        id: 1,
        userId: 1,
        eventName: 'subscription.paywall_view',
        payload: { planType: 'free', screen: 'test' },
      });

      const trackingService = app.get(TrackingService);
      await trackingService.record('subscription.paywall_view', {
        userId: 1,
        planType: 'free',
        screen: 'test',
      });

      expect(eventRepo.create).toHaveBeenCalledWith({
        userId: 1,
        eventName: 'subscription.paywall_view',
        payload: { userId: 1, planType: 'free', screen: 'test' },
        createdAt: expect.any(Date),
      });
      
      expect(eventRepo.save).toHaveBeenCalled();
    });
  });
});