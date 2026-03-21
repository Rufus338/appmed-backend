// src/subscription/subscription.controller.ts
// Contrôleur d'abonnement MENSUEL
import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
  Headers,
  RawBodyRequest,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import Stripe from 'stripe';
import { SubscriptionService } from './subscription.service';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import {
  SUBSCRIPTION_READ_ROLES,
  SUBSCRIPTION_MANAGE_ROLES,
} from '../staff/permissions/role-groups';
import { CreateSubscriptionDto, ChangePlanDto } from './dto/subscription.dto';
import { CreateCheckoutDto } from '../payment/dto/payment.dto';
import { PaymentProvider } from '../payment/interfaces/payment-gateway.interface';
import { PaymentService } from '../payment/payment.service';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import {
  RequiredAction,
  ResourceType,
} from '../security/guards/secure-auth.guard';

@ApiTags('Subscription')
@Controller('subscriptions')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class SubscriptionController {
  private readonly logger = new Logger(SubscriptionController.name);
  private stripe: Stripe;

  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly configService: ConfigService,
    private readonly paymentService: PaymentService,
  ) {
    this.stripe = new Stripe(
      this.configService.get<string>('STRIPE_SECRET_KEY') || 'sk_test_demo',
    );
  }

  // ========== ENDPOINTS PROTÉGÉS ==========

  @Get()
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Récupérer l'abonnement mensuel de la structure" })
  async getSubscription(@Req() req: any) {
    const userId = req.user.userId;
    const subscription =
      await this.subscriptionService.getOrCreateDefaultSubscription(userId);

    return {
      subscription: {
        id: subscription.id,
        planType: subscription.planType,
        status: subscription.status,
        monthlyPrice: subscription.monthlyPriceCents / 100,
        currency: subscription.currency,
        currentPeriodEnd: subscription.currentPeriodEnd,
        daysRemaining: subscription.getDaysRemaining(),
        trialEnd: subscription.trialEnd,
        trialDaysRemaining: subscription.getTrialDaysRemaining(),
        limits: {
          maxStaff: subscription.maxStaff,
          maxPatients: subscription.maxPatients,
          maxMonthlyConsultations: subscription.maxMonthlyConsultations,
        },
        features: {
          hasIAFeatures: subscription.hasIAFeatures,
          hasAdvancedReports: subscription.hasAdvancedReports,
          hasMultiDepartment: subscription.hasMultiDepartment,
          hasApiAccess: subscription.hasApiAccess,
        },
        isActive: subscription.isActive(),
        isTrialing: subscription.isTrialing(),
        canceledAt: subscription.canceledAt,
      },
    };
  }

  @Post('checkout')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Créer une session de paiement (Stripe, Flutterwave, PayPal)',
  })
  @ApiBody({ type: CreateCheckoutDto })
  async createCheckoutSession(@Req() req: any, @Body() dto: CreateCheckoutDto) {
    const userId = req.user.userId;
    return this.subscriptionService.createCheckoutSession(
      userId,
      dto.planType,
      dto.provider,
    );
  }

  @Post('create')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Créer un abonnement mensuel (avec Stripe Elements)',
  })
  @ApiBody({ type: CreateCheckoutDto })
  async createSubscription(@Req() req: any, @Body() dto: CreateCheckoutDto) {
    const userId = req.user.userId;
    const provider = dto.provider || PaymentProvider.STRIPE;
    return this.subscriptionService.createSubscription(
      userId,
      dto.planType,
      provider,
    );
  }

  @Post('change-plan')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Changer de plan mensuel (upgrade/downgrade)' })
  @ApiBody({ type: ChangePlanDto })
  async changePlan(@Req() req: any, @Body() dto: ChangePlanDto) {
    const userId = req.user.userId;
    const subscription = await this.subscriptionService.changePlan(
      userId,
      dto.planType,
    );

    return {
      message: 'Plan mensuel mis à jour avec succès',
      subscription: {
        planType: subscription.planType,
        status: subscription.status,
        monthlyPrice: subscription.monthlyPriceCents / 100,
        currentPeriodEnd: subscription.currentPeriodEnd,
      },
    };
  }

  @Post('cancel')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: "Annuler l'abonnement mensuel" })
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
        ? 'Abonnement annulé immédiatement. Vous êtes passé au plan gratuit.'
        : "Abonnement annulé. Vous garderez l'accès jusqu'à la fin du mois.",
      canceledAt: subscription.canceledAt,
      currentPeriodEnd: subscription.currentPeriodEnd,
      newPlanType: subscription.planType,
    };
  }

  @Post('reactivate')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Réactiver un abonnement annulé' })
  async reactivateSubscription(@Req() req: any) {
    const userId = req.user.userId;
    const subscription =
      await this.subscriptionService.reactivateSubscription(userId);

    return {
      message: 'Abonnement mensuel réactivé',
      status: subscription.status,
      planType: subscription.planType,
    };
  }

  @Post('portal')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Accéder au portail de facturation Stripe' })
  async createPortalSession(@Req() req: any) {
    const userId = req.user.userId;
    return this.subscriptionService.createCustomerPortalSession(userId);
  }

  @Get('plans')
  @ApiOperation({ summary: 'Récupérer les plans mensuels disponibles' })
  getPlans() {
    return {
      billingCycle: 'monthly',
      plans: this.subscriptionService.getPlansInfo(),
    };
  }

  @Post('activate-plan')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: "Activer un plan payant (après période d'essai)",
    description:
      "Transition une structure de TRIALING → ACTIVE et applique les limites du plan sélectionné. Utilisé après la période d'essai pour lancer une souscription payante.",
  })
  async activatePlan(
    @Req() req: any,
    @Body()
    body: {
      planType: 'starter' | 'professional' | 'enterprise';
      reason?: string;
    },
  ) {
    const userId = req.user.userId;
    return this.subscriptionService.activatePlanForUser(userId, body.planType);
  }

  @Post('expiration/run')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary:
      'Déclencher manuellement le traitement des abonnements expirés (dry-run/apply)',
    description:
      'Permet de simuler (dry-run) ou appliquer la rétrogradation automatique vers FREE pour les abonnements manuels expirés.',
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
        ? `${result.downgraded} abonnement(s) expiré(s) seraient rétrogradé(s) (simulation).`
        : `${result.downgraded} abonnement(s) expiré(s) rétrogradé(s).`,
    };
  }

  // ========== WEBHOOKS MULTI-PROVIDERS ==========

  @Post('webhook/stripe')
  @ApiOperation({
    summary: 'Endpoint webhook Stripe (ne pas appeler manuellement)',
  })
  async handleStripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    const webhookSecret = this.configService.get<string>(
      'STRIPE_WEBHOOK_SECRET',
    );

    if (!webhookSecret) {
      this.logger.warn('⚠️ STRIPE_WEBHOOK_SECRET non configuré');
      throw new BadRequestException('Webhook non configuré');
    }

    let event: Stripe.Event;

    try {
      const rawBody = req.rawBody;
      if (!rawBody) {
        throw new BadRequestException('Body raw manquant');
      }

      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch (err: any) {
      this.logger.error(`Erreur webhook Stripe: ${err.message}`);
      throw new BadRequestException(`Webhook Error: ${err.message}`);
    }

    await this.subscriptionService.handleProviderWebhook(
      PaymentProvider.STRIPE,
      event,
    );

    return { received: true, provider: 'stripe' };
  }

  @Post('webhook/flutterwave')
  @ApiOperation({
    summary: 'Endpoint webhook Flutterwave (ne pas appeler manuellement)',
  })
  async handleFlutterwaveWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('verif-hash') signature: string,
  ) {
    const rawBody = req.rawBody;
    if (!rawBody) {
      throw new BadRequestException('Body raw manquant');
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException('Payload JSON Flutterwave invalide');
    }

    const gateway = this.paymentService.getGateway(PaymentProvider.FLUTTERWAVE);
    const event = await gateway.verifyWebhook(payload, signature || '');
    await this.subscriptionService.handleProviderWebhook(
      PaymentProvider.FLUTTERWAVE,
      event,
    );

    return { received: true, provider: 'flutterwave' };
  }

  @Post('webhook/paypal')
  @ApiOperation({
    summary: 'Endpoint webhook PayPal (ne pas appeler manuellement)',
  })
  async handlePayPalWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('paypal-transmission-id') transmissionId: string,
  ) {
    const rawBody = req.rawBody;
    if (!rawBody) {
      throw new BadRequestException('Body raw manquant');
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException('Payload JSON PayPal invalide');
    }

    const gateway = this.paymentService.getGateway(PaymentProvider.PAYPAL);
    const event = await gateway.verifyWebhook(payload, transmissionId || '');
    await this.subscriptionService.handleProviderWebhook(
      PaymentProvider.PAYPAL,
      event,
    );

    return { received: true, provider: 'paypal' };
  }
}
