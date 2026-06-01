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
import { SubscriptionPlanService } from './services/subscription-plan.service';
import { QuotaExtensionService } from './services/quota-extension.service';
import { QuotaUsageService } from './services/quota-usage.service';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import {
  SUBSCRIPTION_MANAGE_ROLES,
  SUBSCRIPTION_READ_ROLES,
} from '../staff/permissions/role-groups';
import { ChangePlanDto } from './dto/subscription.dto';
import { PurchaseIaQuotaDto, PricingPageResponseDto } from './dto/subscription-plan.dto';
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
    private readonly planService: SubscriptionPlanService,
    private readonly quotaExtensionService: QuotaExtensionService,
    private readonly quotaUsageService: QuotaUsageService,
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

  // ========== NOUVEAUX ENDPOINTS POUR LES PLANS ET QUOTAS ==========

  @Get('pricing-page')
  @ApiOperation({
    summary: 'Page de pricing avec tous les plans disponibles',
  })
  async getPricingPage(): Promise<PricingPageResponseDto> {
    const plans = await this.planService.getAllPlans();
    
    return {
      plans: plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        displayName: plan.displayName,
        priceUsd: parseFloat(plan.priceUsd.toString()),
        quotaStaff: plan.quotaStaff,
        quotaPatients: plan.quotaPatients,
        quotaConsultations: plan.quotaConsultations,
        quotaIaConsultation: plan.quotaIaConsultation,
        quotaHospitalizations: plan.quotaHospitalizations,
        quotaIaHospitalisation: plan.quotaIaHospitalisation,
        featurePharmacy: plan.featurePharmacy,
        featureSchedule: plan.featureSchedule,
        featureMessaging: plan.featureMessaging,
        isEnterprise: plan.isEnterprise,
      })),
      addonPrice: 5, // 5$ pour 100 requêtes
      addonRequests: 100,
      currency: 'USD',
    };
  }

  @Get('quota-status')
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: 'Obtenir le statut des quotas actuels de la structure',
  })
  async getQuotaStatus(@Req() req: any) {
    const userId = req.user.userId;
    const subscription = await this.subscriptionService.getOrCreateDefaultSubscription(userId);
    
    // Récupérer le plan actuel
    let plan = await this.planService.getPlanById(subscription.planType as any);
    if (!plan) {
      plan = await this.planService.getDefaultPlan();
    }

    const quotaStatus = await this.quotaUsageService.getQuotaStatus(userId, plan);
    const currentMonthStats = await this.quotaUsageService.getCurrentMonthUsageStats(userId);

    return {
      currentPlan: {
        id: plan.id,
        name: plan.displayName,
        isEnterprise: plan.isEnterprise,
      },
      period: currentMonthStats,
      quotas: quotaStatus,
      message: 'Affichage: vert (0-79%) | orange (80-99%) | rouge (100%)',
    };
  }

  @Get('ia-extensions')
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: 'Obtenir le statut des extensions de quota IA',
  })
  async getIaExtensionStatus(@Req() req: any) {
    const userId = req.user.userId;
    const extensionStatus = await this.quotaExtensionService.getExtensionStatus(userId);

    return {
      ...extensionStatus,
      addOnPrice: 5.0,
      addOnRequestsCount: 100,
      currency: 'USD',
      message: 'Achetez des requêtes IA supplémentaires pour continuez au-delà de votre quota mensuel',
    };
  }

  @Post('ia-extensions/purchase')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Acheter une extension de quota IA (5$ = 100 requêtes)',
  })
  @ApiBody({ type: PurchaseIaQuotaDto })
  async purchaseIaExtension(@Req() req: any, @Body() dto: PurchaseIaQuotaDto) {
    const userId = req.user.userId;
    const subscription = await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    // Récupérer le plan actuel
    let plan = await this.planService.getPlanById(subscription.planType as any);
    if (!plan) {
      plan = await this.planService.getDefaultPlan();
    }

    // Les plans Entreprise ne peuvent pas acheter d'extensions
    if (plan.isEnterprise) {
      throw new ForbiddenException(
        'Les plans Entreprise ne peuvent pas acheter d\'extensions de quota. Contactez-nous pour plus d\'informations.',
      );
    }

    const extensions = [];
    for (let i = 0; i < (dto.quantity || 1); i++) {
      const extension = await this.quotaExtensionService.purchaseIaQuotaExtension(userId, plan);
      extensions.push({
        id: extension.id,
        requestsTotal: extension.requestsTotal,
        expiresAt: extension.expiresAt.toISOString(),
        pricePaid: extension.pricePaid,
      });
    }

    // Log du tracking
    await this.trackingService.record('quota_extension.purchased', {
      userId,
      planId: plan.id,
      quantity: dto.quantity || 1,
      totalPrice: (dto.quantity || 1) * 5.0,
    });

    const lastExtension = extensions[extensions.length - 1];
    return {
      success: true,
      message: `${dto.quantity || 1} extension(s) de quota IA achetée(s) avec succès`,
      extensions,
      totalCost: {
        amount: (dto.quantity || 1) * 5.0,
        currency: 'USD',
      },
      validUntil: lastExtension?.expiresAt,
    };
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
