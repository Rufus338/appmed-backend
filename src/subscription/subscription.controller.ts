import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import {
  SUBSCRIPTION_MANAGE_ROLES,
  SUBSCRIPTION_READ_ROLES,
} from '../staff/permissions/role-groups';
import { ChangePlanDto } from './dto/subscription.dto';

const WHATSAPP_CONTACT_URL = 'https://wa.me/243981877500';

@ApiTags('Subscription')
@Controller('subscriptions')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class SubscriptionController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly trackingService: TrackingService,
  ) {}

  @Get()
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Récupérer l'abonnement de la structure" })
  async getSubscription(@Req() req: any) {
    const userId = req.user.userId;
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    return {
      subscription: {
        id: subscription.id,
        plan: subscription.planType,
        planType: subscription.planType,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        monthlyPrice: subscription.monthlyPriceCents / 100,
        currency: subscription.currency,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        daysRemaining: subscription.getDaysRemaining(),
        trialEnd: subscription.trialEnd,
        trialDaysRemaining: subscription.getTrialDaysRemaining(),
        modulesEnabled: subscription.getNormalizedModulesEnabled(),
        limits: {
          maxStaff: subscription.maxStaff,
          maxPatients: subscription.maxPatients,
          maxMonthlyConsultations: subscription.maxMonthlyConsultations,
          maxActiveHospitalizations: subscription.maxActiveHospitalizations,
          maxMonthlySurgeries: subscription.maxMonthlySurgeries,
        },
        features: {
          hasIAFeatures: subscription.hasIAFeatures,
          hasAdvancedReports: subscription.hasAdvancedReports,
          hasMultiDepartment: subscription.hasMultiDepartment,
          hasApiAccess: subscription.hasApiAccess,
          hasScheduleAccess: subscription.hasScheduleAccess,
        },
        isActive: subscription.isActive(),
        isTrialing: subscription.isTrialing(),
        canceledAt: subscription.canceledAt,
        expiresSoon:
          subscription.status !== 'expired' &&
          subscription.getDaysRemaining() <= 7,
      },
      paymentStatus: 'disabled',
      renewalContact: WHATSAPP_CONTACT_URL,
    };
  }

  @Post('change-plan')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: 'Changer de plan (mode manuel)' })
  @ApiBody({ type: ChangePlanDto })
  async changePlan(@Req() req: any, @Body() dto: ChangePlanDto) {
    const userId = req.user.userId;
    const subscription = await this.subscriptionService.changePlan(
      userId,
      dto.planType,
    );
    await this.trackingService.recordSubscriptionRenewed(userId, {
      planType: subscription.planType,
      billingCycle: subscription.billingCycle,
      source: 'change_plan',
    });

    return {
      message: 'Plan mis à jour avec succès',
      subscription: {
        plan: subscription.planType,
        planType: subscription.planType,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        monthlyPrice: subscription.monthlyPriceCents / 100,
        modulesEnabled: subscription.getNormalizedModulesEnabled(),
        currentPeriodEnd: subscription.currentPeriodEnd,
      },
      renewalContact: WHATSAPP_CONTACT_URL,
    };
  }

  @Post('cancel')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: "Annuler l'abonnement (mode manuel)" })
  async cancelSubscription(
    @Req() req: any,
    @Body() body: { immediately?: boolean },
  ) {
    const userId = req.user.userId;
    const subscription = await this.subscriptionService.cancelSubscription(
      userId,
      body.immediately || false,
    );

    return {
      message: body.immediately
        ? 'Abonnement annulé immédiatement.'
        : 'Abonnement annulé à la fin de la période en cours.',
      canceledAt: subscription.canceledAt,
      currentPeriodEnd: subscription.currentPeriodEnd,
      newPlanType: subscription.planType,
      renewalContact: WHATSAPP_CONTACT_URL,
    };
  }

  @Post('reactivate')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: 'Réactiver un abonnement annulé' })
  async reactivateSubscription(@Req() req: any) {
    const userId = req.user.userId;
    const subscription =
      await this.subscriptionService.reactivateSubscription(userId);
    await this.trackingService.recordSubscriptionRenewed(userId, {
      planType: subscription.planType,
      billingCycle: subscription.billingCycle,
      source: 'reactivate',
    });

    return {
      message: 'Abonnement réactivé',
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      planType: subscription.planType,
      renewalContact: WHATSAPP_CONTACT_URL,
    };
  }

  @Get('plans')
  @ApiOperation({ summary: 'Récupérer les plans disponibles' })
  getPlans() {
    return {
      billingCycle: 'monthly',
      availableBillingCycles: ['monthly', 'yearly'],
      paymentStatus: 'disabled',
      renewalContact: WHATSAPP_CONTACT_URL,
      plans: this.subscriptionService.getPlansInfo(),
    };
  }

  @Post('activate-plan')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({
    summary: "Activer un plan payant (après période d'essai)",
  })
  async activatePlan(
    @Req() req: any,
    @Body()
    body: {
      planType: 'starter' | 'professional' | 'pro_plus' | 'enterprise';
      reason?: string;
    },
  ) {
    const userId = req.user.userId;
    const result = await this.subscriptionService.activatePlanForUser(
      userId,
      body.planType,
    );
    await this.trackingService.recordSubscriptionRenewed(userId, {
      planType: result.subscription.planType,
      billingCycle: result.subscription.billingCycle,
      source: 'self_activate',
    });
    return result;
  }

  @Post('events')
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({ summary: 'Enregistrer un événement business abonnement' })
  async trackSubscriptionEvent(
    @Req() req: any,
    @Body() body: { event: string; metadata?: Record<string, any> },
  ) {
    const userId = req.user.userId;
    await this.trackingService.record(body?.event, {
      userId,
      ...(body?.metadata || {}),
    });

    return {
      ok: true,
      event: body?.event,
    };
  }

  @Post('expiration/run')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Déclencher le traitement des abonnements expirés',
  })
  async runExpirationBatch(@Body() body: { dryRun?: boolean; limit?: number }) {
    const dryRun = body?.dryRun === true;
    const limit = Number.isFinite(Number(body?.limit))
      ? Number(body?.limit)
      : 1000;

    const result =
      await this.subscriptionService.processExpiredManualSubscriptions(
        limit,
        dryRun,
      );

    return {
      ok: true,
      mode: dryRun ? 'dry-run' : 'apply',
      applied: !dryRun,
      checked: result.checked,
      downgraded: result.downgraded,
      message: dryRun
        ? `${result.downgraded} abonnement(s) expiré(s) seraient marqués expirés (simulation).`
        : `${result.downgraded} abonnement(s) marqués expirés.`,
    };
  }
}
