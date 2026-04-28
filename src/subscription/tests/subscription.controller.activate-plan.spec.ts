import { ForbiddenException } from '@nestjs/common';
import { SubscriptionController } from '../subscription.controller';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';

describe('SubscriptionController - hardened self-service subscription flows', () => {
  let controller: SubscriptionController;
  let service: any;
  let trackingService: any;

  const mockRequest = {
    user: {
      userId: 1,
      email: 'test@example.com',
      role: 'admin',
      type: 'staff',
    },
  };

  beforeEach(() => {
    service = {
      activatePlanForUser: jest.fn(),
      changePlan: jest.fn(),
      cancelSubscription: jest.fn(),
      reactivateSubscription: jest.fn(),
      processExpiredManualSubscriptions: jest.fn(),
    };

    trackingService = {
      recordSubscriptionRenewed: jest.fn(),
      record: jest.fn().mockResolvedValue(undefined),
    };

    controller = new SubscriptionController(
      service as SubscriptionService,
      trackingService as TrackingService,
    );
  });

  describe('POST /subscriptions/activate-plan', () => {
    it('blocks self-service activation and redirects user to manual support flow', async () => {
      const promise = controller.activatePlan(mockRequest, {
        planType: 'professional',
        billingCycle: 'yearly',
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
      await promise.catch((error: ForbiddenException) => {
        expect(error.getResponse()).toMatchObject({
          message: expect.stringContaining('pas disponible en libre-service'),
          renewalContact: 'https://wa.me/243981877500',
          code: 'SUBSCRIPTION_MANUAL_ACTION_REQUIRED',
        });
      });

      expect(service.activatePlanForUser).not.toHaveBeenCalled();
      expect(trackingService.recordSubscriptionRenewed).not.toHaveBeenCalled();
      expect(trackingService.record).toHaveBeenCalledWith(
        'subscription.self_service_blocked',
        expect.objectContaining({
          userId: 1,
          source: 'activate_plan',
          targetPlan: 'professional',
        }),
      );
    });
  });

  describe('POST /subscriptions/change-plan', () => {
    it('blocks self-service plan changes even for tenant admins', async () => {
      const promise = controller.changePlan(mockRequest, {
        planType: 'enterprise',
      } as any);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
      expect(service.changePlan).not.toHaveBeenCalled();
      expect(trackingService.record).toHaveBeenCalledWith(
        'subscription.self_service_blocked',
        expect.objectContaining({
          userId: 1,
          source: 'change_plan',
          targetPlan: 'enterprise',
        }),
      );
    });
  });

  describe('POST /subscriptions/reactivate', () => {
    it('blocks self-service reactivation to prevent restoring paid access without review', async () => {
      const promise = controller.reactivateSubscription(mockRequest);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
      expect(service.reactivateSubscription).not.toHaveBeenCalled();
      expect(trackingService.record).toHaveBeenCalledWith(
        'subscription.self_service_blocked',
        expect.objectContaining({
          userId: 1,
          source: 'reactivate',
        }),
      );
    });
  });

  describe('POST /subscriptions/cancel', () => {
    it('still allows canceling a subscription explicitly', async () => {
      service.cancelSubscription.mockResolvedValue({
        canceledAt: new Date('2026-01-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-01-31T00:00:00.000Z'),
        planType: 'professional',
      } as any);

      const result = await controller.cancelSubscription(mockRequest, {
        immediately: true,
      });

      expect(service.cancelSubscription).toHaveBeenCalledWith(1, true);
      expect(result).toMatchObject({
        message: 'Abonnement annulé immédiatement.',
        newPlanType: 'professional',
        renewalContact: 'https://wa.me/243981877500',
      });
    });
  });

  describe('POST /subscriptions/expiration/run', () => {
    it('blocks tenant admins from triggering the global expiration batch', async () => {
      const promise = controller.runExpirationBatch({
        dryRun: true,
        limit: 500,
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
      await promise.catch((error: ForbiddenException) => {
        expect(error.getResponse()).toMatchObject({
          message: expect.stringContaining('réservé aux automations internes'),
          code: 'SUBSCRIPTION_BATCH_OWNER_ONLY',
        });
      });

      expect(service.processExpiredManualSubscriptions).not.toHaveBeenCalled();
    });
  });
});
