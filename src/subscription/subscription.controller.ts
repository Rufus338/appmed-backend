import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
} from '@nestjs/common';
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
import { SubscriptionBillingCycle } from './subscription.entity';

const WHATSAPP_CONTACT_URL = 'https://wa.me/243981877500';
const SELF_SERVICE_SUBSCRIPTION_BLOCK_MESSAGE =
  "Cette action d'abonnement n'est pas disponible en libre-service. Contactez-nous sur WhatsApp pour traitement manuel.";
const EXPIRATION_BATCH_BLOCK_MESSAGE =
  'Le traitement global des expirations est réservé aux automations internes et au owner control.';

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
    const subscriptionView =
      this.subscriptionService.buildSubscriptionView(subscription);

    return {
      subscription: {
        ...subscriptionView,
        expiresSoon:
          subscription.status !== 'expired' &&
          subscriptionView.daysRemaining <= 7,
      },
      paymentStatus: 'disabled',
      renewalContact: WHATSAPP_CONTACT_URL,
    };
  }

  @Get('usage')
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: 'Récupérer les quotas utilisateur alignés sur la source admin',
  })
  async getQuotaUsage(@Req() req: any) {
    return this.subscriptionService.getQuotaUsageSummary(req.user.userId);
  }

  @Post('change-plan')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: 'Changer de plan (mode manuel)' })
  @ApiBody({ type: ChangePlanDto })
  async changePlan(@Req() req: any, @Body() dto: ChangePlanDto) {
    const userId = req.user.userId;
    await this.blockSelfServiceSubscriptionAction(
      userId,
      'change_plan',
      dto.planType,
    );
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
    await this.blockSelfServiceSubscriptionAction(userId, 'reactivate');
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
      billingCycle?: SubscriptionBillingCycle | 'monthly' | 'yearly';
      reason?: string;
    },
  ) {
    const userId = req.user.userId;
    await this.blockSelfServiceSubscriptionAction(
      userId,
      'activate_plan',
      body.planType,
    );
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
  async runExpirationBatch(
    @Body() _body: { dryRun?: boolean; limit?: number },
  ) {
    throw new ForbiddenException({
      message: EXPIRATION_BATCH_BLOCK_MESSAGE,
      code: 'SUBSCRIPTION_BATCH_OWNER_ONLY',
    });
  }

  private async blockSelfServiceSubscriptionAction(
    userId: number,
    source: 'change_plan' | 'reactivate' | 'activate_plan',
    targetPlan?: string,
  ): Promise<never> {
    await this.trackingService.record('subscription.self_service_blocked', {
      userId,
      source,
      targetPlan,
      renewalContact: WHATSAPP_CONTACT_URL,
    });

    throw new ForbiddenException({
      message: SELF_SERVICE_SUBSCRIPTION_BLOCK_MESSAGE,
      renewalContact: WHATSAPP_CONTACT_URL,
      code: 'SUBSCRIPTION_MANUAL_ACTION_REQUIRED',
    });
  }
}
