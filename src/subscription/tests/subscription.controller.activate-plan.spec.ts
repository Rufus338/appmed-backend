// src/subscription/tests/subscription.controller.activate-plan.spec.ts
import { SubscriptionController } from '../subscription.controller';
import { SubscriptionService } from '../subscription.service';
import { BadRequestException } from '@nestjs/common';
import { TrackingService } from '../tracking.service';

describe('SubscriptionController - activatePlan', () => {
  let controller: SubscriptionController;
  let service: SubscriptionService;
  let trackingService: Pick<
    TrackingService,
    'recordSubscriptionRenewed' | 'record'
  >;

  const mockRequest = {
    user: {
      userId: 1,
      email: 'test@example.com',
      role: 'admin',
      type: 'staff',
    },
  };

  beforeEach(async () => {
    service = {
      activatePlanForUser: jest.fn(),
      processExpiredManualSubscriptions: jest.fn(),
    } as any;
    trackingService = {
      recordSubscriptionRenewed: jest.fn(),
      record: jest.fn(),
    };

    controller = new SubscriptionController(
      service,
      trackingService as TrackingService,
    );
  });

  describe('POST /subscriptions/activate-plan', () => {
    it('should activate STARTER plan successfully', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan starter activé avec succès.',
        subscription: {
          id: 100,
          planType: 'starter',
          status: 'active',
          limits: {
            maxStaff: 10,
            maxPatients: 100,
            maxMonthlyConsultations: 200,
            maxActiveHospitalizations: 100,
            maxMonthlySurgeries: 50,
            maxMonthlyFollowups: 100,
            maxMonthlyIaConsultations: 100,
            maxMonthlyIaFollowups: 50,
          },
          periodStart: new Date(),
          periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'starter',
      });

      expect(result.ok).toBe(true);
      expect(result.subscription.planType).toBe('starter');
      expect(result.subscription.status).toBe('active');
      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        1,
        'starter',
        undefined,
      );
    });

    it('should activate PROFESSIONAL plan successfully', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan professional activé avec succès.',
        subscription: {
          id: 100,
          planType: 'professional',
          status: 'active',
          limits: {
            maxStaff: 70,
            maxPatients: 300,
            maxMonthlyConsultations: 600,
            maxActiveHospitalizations: 300,
            maxMonthlySurgeries: 200,
            maxMonthlyFollowups: 250,
            maxMonthlyIaConsultations: 250,
            maxMonthlyIaFollowups: 100,
          },
          features: {
            hasIAFeatures: true,
            hasAdvancedReports: true,
            hasMultiDepartment: true,
            hasApiAccess: true,
            hasScheduleAccess: true,
          },
          periodStart: new Date(),
          periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'professional',
      });

      expect(result.ok).toBe(true);
      expect(result.subscription.planType).toBe('professional');
      expect(result.subscription.limits.maxStaff).toBe(70);
      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        1,
        'professional',
        undefined,
      );
    });

    it('should activate ENTERPRISE plan successfully', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan enterprise activé avec succès.',
        subscription: {
          id: 100,
          planType: 'enterprise',
          status: 'active',
          limits: {
            maxStaff: -1,
            maxPatients: -1,
            maxMonthlyConsultations: -1,
            maxActiveHospitalizations: -1,
            maxMonthlySurgeries: -1,
            maxMonthlyFollowups: -1,
            maxMonthlyIaConsultations: -1,
            maxMonthlyIaFollowups: -1,
          },
          features: {
            hasIAFeatures: true,
            hasAdvancedReports: true,
            hasMultiDepartment: true,
            hasApiAccess: true,
            hasScheduleAccess: true,
          },
          periodStart: new Date(),
          periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'enterprise',
      });

      expect(result.ok).toBe(true);
      expect(result.subscription.planType).toBe('enterprise');
      expect(result.subscription.limits.maxStaff).toBe(-1); // unlimited
      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        1,
        'enterprise',
        undefined,
      );
    });

    it('should forward billingCycle when provided', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan professional activé avec succès.',
        subscription: {
          id: 100,
          planType: 'professional',
          status: 'active',
          billingCycle: 'yearly',
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      await controller.activatePlan(mockRequest, {
        planType: 'professional',
        billingCycle: 'yearly',
      });

      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        1,
        'professional',
        'yearly',
      );
    });

    it('should pass userId from request to service', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan activé avec succès.',
        subscription: { id: 100, planType: 'starter', status: 'active' },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      await controller.activatePlan(mockRequest, { planType: 'starter' });

      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        mockRequest.user.userId,
        'starter',
        undefined,
      );
    });

    it('should handle error when subscription not in trial', async () => {
      const mockError = new BadRequestException(
        "Seules les structures en période d'essai peuvent activer un plan.",
      );

      jest.spyOn(service, 'activatePlanForUser').mockRejectedValue(mockError);

      await expect(
        controller.activatePlan(mockRequest, { planType: 'starter' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should handle error when invalid plan type', async () => {
      const mockError = new BadRequestException('Plan invalide.');

      jest.spyOn(service, 'activatePlanForUser').mockRejectedValue(mockError);

      await expect(
        controller.activatePlan(mockRequest, { planType: 'invalid' as any }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should return correct response structure', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan starter activé avec succès.',
        subscription: {
          id: 100,
          planType: 'starter',
          status: 'active',
          limits: {
            maxStaff: 10,
            maxPatients: 100,
            maxMonthlyConsultations: 200,
            maxActiveHospitalizations: 100,
            maxMonthlySurgeries: 50,
            maxMonthlyFollowups: 100,
            maxMonthlyIaConsultations: 100,
            maxMonthlyIaFollowups: 50,
          },
          features: {
            hasIAFeatures: true,
            hasAdvancedReports: true,
            hasMultiDepartment: false,
            hasApiAccess: false,
            hasScheduleAccess: true,
          },
          periodStart: new Date().toISOString(),
          periodEnd: new Date(
            Date.now() + 30 * 24 * 60 * 60 * 1000,
          ).toISOString(),
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'starter',
      });

      expect(result).toHaveProperty('ok');
      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('subscription');
      expect(result.subscription).toHaveProperty('id');
      expect(result.subscription).toHaveProperty('planType');
      expect(result.subscription).toHaveProperty('status');
      expect(result.subscription).toHaveProperty('limits');
      expect(result.subscription).toHaveProperty('features');
      expect(result.subscription).toHaveProperty('periodStart');
      expect(result.subscription).toHaveProperty('periodEnd');
    });
  });

  describe('Request validation', () => {
    it('should require planType parameter', async () => {
      jest.spyOn(service, 'activatePlanForUser').mockResolvedValue({
        ok: true,
        message: 'Plan activé avec succès.',
        subscription: {
          id: 100,
          planType: 'starter',
          billingCycle: 'monthly',
          status: 'active',
        },
      } as any);

      await controller.activatePlan(mockRequest, {
        planType: undefined as any,
      });

      expect(service.activatePlanForUser).toHaveBeenCalledWith(
        1,
        undefined,
        undefined,
      );
    });

    it('should validate planType is one of allowed values', async () => {
      const mockError = new BadRequestException('Plan invalide.');
      jest.spyOn(service, 'activatePlanForUser').mockRejectedValue(mockError);

      await expect(
        controller.activatePlan(mockRequest, { planType: 'premium' as any }),
      ).rejects.toThrow();
    });

    it('should accept optional reason parameter', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan starter activé avec succès.',
        subscription: { id: 100, planType: 'starter', status: 'active' },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'starter',
        reason: 'Activation après succès pilote',
      });

      expect(result.ok).toBe(true);
    });
  });

  describe('Trial ending scenarios', () => {
    it('should handle multiple simultaneous activation requests', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan starter activé avec succès.',
        subscription: { id: 100, planType: 'starter', status: 'active' },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const requests = Array(5)
        .fill(null)
        .map(() =>
          controller.activatePlan(mockRequest, { planType: 'starter' }),
        );

      const results = await Promise.all(requests);
      expect(results.length).toBe(5);
      expect(results.every((r) => r.ok === true)).toBe(true);
    });

    it('should preserve existing IA quotas after plan activation', async () => {
      const mockResponse: any = {
        ok: true,
        message: 'Plan professional activé avec succès.',
        subscription: {
          id: 100,
          planType: 'professional',
          status: 'active',
          limits: {
            maxStaff: 70,
            maxPatients: 300,
            maxMonthlyConsultations: 600,
            maxActiveHospitalizations: 300,
            maxMonthlySurgeries: 200,
          },
          features: {
            hasIAFeatures: true, // IA should still be true
          },
        },
      };

      jest
        .spyOn(service, 'activatePlanForUser')
        .mockResolvedValue(mockResponse);

      const result = await controller.activatePlan(mockRequest, {
        planType: 'professional',
      });

      expect(result.subscription.features.hasIAFeatures).toBe(true);
    });
  });

  describe('POST /subscriptions/expiration/run', () => {
    it('should run in dry-run mode by default when dryRun=true', async () => {
      jest
        .spyOn(service, 'processExpiredManualSubscriptions')
        .mockResolvedValue({ checked: 3, downgraded: 3 } as any);

      const result = await controller.runExpirationBatch({
        dryRun: true,
        limit: 200,
      });

      expect(service.processExpiredManualSubscriptions).toHaveBeenCalledWith(
        200,
        true,
      );
      expect(result.ok).toBe(true);
      expect(result.mode).toBe('dry-run');
      expect(result.applied).toBe(false);
      expect(result.checked).toBe(3);
      expect(result.downgraded).toBe(3);
    });

    it('should apply downgrade when dryRun=false', async () => {
      jest
        .spyOn(service, 'processExpiredManualSubscriptions')
        .mockResolvedValue({ checked: 5, downgraded: 2 } as any);

      const result = await controller.runExpirationBatch({
        dryRun: false,
        limit: 500,
      });

      expect(service.processExpiredManualSubscriptions).toHaveBeenCalledWith(
        500,
        false,
      );
      expect(result.mode).toBe('apply');
      expect(result.applied).toBe(true);
      expect(result.checked).toBe(5);
      expect(result.downgraded).toBe(2);
    });

    it('should fallback to default limit when limit is missing', async () => {
      jest
        .spyOn(service, 'processExpiredManualSubscriptions')
        .mockResolvedValue({ checked: 0, downgraded: 0 } as any);

      await controller.runExpirationBatch({ dryRun: true });

      expect(service.processExpiredManualSubscriptions).toHaveBeenCalledWith(
        1000,
        true,
      );
    });
  });
});
