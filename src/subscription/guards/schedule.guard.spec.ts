// src/subscription/guards/schedule.guard.spec.ts
// Tests unitaires pour ScheduleGuard
// Dépendances: Jest, NestJS testing
// Comment tester: npm run test -- schedule.guard.spec.ts

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ScheduleGuard, REQUIRE_SCHEDULE_ACCESS_KEY } from './schedule.guard';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { PlanType, SubscriptionStatus } from '../subscription.entity';

describe('ScheduleGuard', () => {
  let guard: ScheduleGuard;
  let reflector: jest.Mocked<Reflector>;
  let subscriptionService: jest.Mocked<SubscriptionService>;
  let trackingService: jest.Mocked<TrackingService>;

  const mockExecutionContext = {
    switchToHttp: () => ({
      getRequest: () => ({
        user: { userId: 1 },
        url: '/api/schedule/create',
        method: 'POST',
      }),
    }),
    getHandler: jest.fn(),
    getClass: jest.fn(),
  } as unknown as ExecutionContext;

  beforeEach(async () => {
    const mockReflector = {
      getAllAndOverride: jest.fn(),
    };

    const mockSubscriptionService = {
      getOrCreateDefaultSubscription: jest.fn(),
    };

    const mockTrackingService = {
      recordScheduleAccessBlocked: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleGuard,
        {
          provide: Reflector,
          useValue: mockReflector,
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

    guard = module.get<ScheduleGuard>(ScheduleGuard);
    reflector = module.get(Reflector);
    subscriptionService = module.get(SubscriptionService);
    trackingService = module.get(TrackingService);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  describe('canActivate', () => {
    it('should allow access when guard is not required', async () => {
      reflector.getAllAndOverride.mockReturnValue(false);

      const result = await guard.canActivate(mockExecutionContext);

      expect(result).toBe(true);
      expect(
        subscriptionService.getOrCreateDefaultSubscription,
      ).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when user is not authenticated', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const contextWithoutUser = {
        ...mockExecutionContext,
        switchToHttp: () => ({
          getRequest: () => ({ user: null }),
        }),
      } as ExecutionContext;

      await expect(guard.canActivate(contextWithoutUser)).rejects.toThrow(
        new ForbiddenException('Utilisateur non authentifié'),
      );
    });

    it('should allow access for Professional plan', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const proSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.PROFESSIONAL,
        status: SubscriptionStatus.ACTIVE,
        hasScheduleAccess: true,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        proSubscription as any,
      );

      const result = await guard.canActivate(mockExecutionContext);

      expect(result).toBe(true);
      expect(
        trackingService.recordScheduleAccessBlocked,
      ).not.toHaveBeenCalled();
    });

    it('should allow access for Enterprise plan', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const enterpriseSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.ENTERPRISE,
        status: SubscriptionStatus.ACTIVE,
        hasScheduleAccess: true,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        enterpriseSubscription as any,
      );

      const result = await guard.canActivate(mockExecutionContext);

      expect(result).toBe(true);
      expect(
        trackingService.recordScheduleAccessBlocked,
      ).not.toHaveBeenCalled();
    });

    it('should block access for Free plan and track event', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const freeSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        hasScheduleAccess: false,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        freeSubscription as any,
      );

      await expect(guard.canActivate(mockExecutionContext)).rejects.toThrow(
        new ForbiddenException(
          "Le module planning n'est pas inclus dans votre abonnement actuel. Activez un plan Starter ou supérieur pour y accéder.",
        ),
      );

      expect(trackingService.recordScheduleAccessBlocked).toHaveBeenCalledWith(
        1,
        PlanType.FREE,
        'post_api_schedule_create',
      );
    });

    it('should allow access for Starter plan when the feature flag is enabled', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const starterSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.STARTER,
        status: SubscriptionStatus.ACTIVE,
        hasScheduleAccess: true,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        starterSubscription as any,
      );

      const result = await guard.canActivate(mockExecutionContext);

      expect(result).toBe(true);
      expect(
        trackingService.recordScheduleAccessBlocked,
      ).not.toHaveBeenCalled();
    });

    it('should block access when the subscription is expired even if the plan normally includes planning', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const expiredProfessionalSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.PROFESSIONAL,
        status: SubscriptionStatus.EXPIRED,
        hasScheduleAccess: true,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        expiredProfessionalSubscription as any,
      );

      await expect(guard.canActivate(mockExecutionContext)).rejects.toThrow(
        ForbiddenException,
      );
      expect(trackingService.recordScheduleAccessBlocked).toHaveBeenCalledWith(
        1,
        PlanType.PROFESSIONAL,
        'post_api_schedule_create',
      );
    });

    it('should extract correct screen name from different URLs', async () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      const freeSubscription = {
        id: 1,
        userId: 1,
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        hasScheduleAccess: false,
      };

      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue(
        freeSubscription as any,
      );

      // Test different URL patterns
      const testCases = [
        { url: '/api/schedule/create', expected: 'api_schedule_create' },
        { url: '/api/schedule/edit/123', expected: 'api_schedule_edit' },
        { url: '/api/schedule/view/456', expected: 'api_schedule_view' },
        { url: '/api/schedule', expected: 'api_schedule' },
      ];

      for (const testCase of testCases) {
        const contextWithUrl = {
          ...mockExecutionContext,
          switchToHttp: () => ({
            getRequest: () => ({
              user: { userId: 1 },
              url: testCase.url,
              method: 'GET',
            }),
          }),
        } as ExecutionContext;

        await expect(guard.canActivate(contextWithUrl)).rejects.toThrow(
          ForbiddenException,
        );

        expect(
          trackingService.recordScheduleAccessBlocked,
        ).toHaveBeenCalledWith(1, PlanType.FREE, `get_${testCase.expected}`);
      }
    });
  });
});
