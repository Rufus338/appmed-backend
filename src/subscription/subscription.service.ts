// src/subscription/subscription.service.ts
// Service d'abonnement MENSUEL pour les structures de santé
import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  Subscription,
  SubscriptionStatus,
  PlanType,
} from './subscription.entity';
import { User } from '../user/user.entity';
import { PaymentService } from '../payment/payment.service';
import {
  PaymentProvider,
  WebhookEvent,
} from '../payment/interfaces/payment-gateway.interface';
import {
  AuditAction,
  AuditLog,
  AuditResourceType,
} from '../audit/audit.entity';
import Stripe from 'stripe';

// Configuration des plans MENSUELS
export interface PlanConfig {
  maxStaff: number;
  maxPatients: number;
  maxMonthlyConsultations: number;
  maxActiveHospitalizations: number;
  maxMonthlySurgeries: number;
  hasIAFeatures: boolean;
  hasAdvancedReports: boolean;
  hasMultiDepartment: boolean;
  hasApiAccess: boolean;
  hasScheduleAccess: boolean;
  monthlyPriceCents: number;
  currency: string;
}

const PLAN_CONFIGS: Record<PlanType, PlanConfig> = {
  [PlanType.FREE]: {
    maxStaff: -1,
    maxPatients: 30,
    maxMonthlyConsultations: 60,
    maxActiveHospitalizations: 30,
    maxMonthlySurgeries: -1,
    hasIAFeatures: true,
    hasAdvancedReports: false,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: false,
    monthlyPriceCents: 0,
    currency: 'USD',
  },
  [PlanType.STARTER]: {
    maxStaff: -1,
    maxPatients: 100,
    maxMonthlyConsultations: 200,
    maxActiveHospitalizations: 100,
    maxMonthlySurgeries: -1,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: false,
    monthlyPriceCents: 3000,
    currency: 'USD',
  },
  [PlanType.PROFESSIONAL]: {
    maxStaff: -1,
    maxPatients: 300,
    maxMonthlyConsultations: 600,
    maxActiveHospitalizations: 300,
    maxMonthlySurgeries: -1,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: false,
    hasScheduleAccess: true,
    monthlyPriceCents: 5000,
    currency: 'USD',
  },
  [PlanType.ENTERPRISE]: {
    maxStaff: -1,
    maxPatients: -1,
    maxMonthlyConsultations: -1,
    maxActiveHospitalizations: -1,
    maxMonthlySurgeries: -1,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: true,
    hasScheduleAccess: true,
    monthlyPriceCents: 10000,
    currency: 'USD',
  },
};

const BILLING_PERIOD_DAYS = 30;
const BILLING_PERIOD_MS = BILLING_PERIOD_DAYS * 24 * 60 * 60 * 1000;

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @InjectRepository(Subscription)
    private subscriptionRepo: Repository<Subscription>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(AuditLog)
    private auditLogRepo: Repository<AuditLog>,
    private configService: ConfigService,
    private paymentService: PaymentService,
  ) {}

  // ========== GESTION DES CLIENTS (TOUS PROVIDERS) ==========

  async getOrCreateCustomer(
    userId: number,
    provider: PaymentProvider = PaymentProvider.STRIPE,
  ): Promise<string> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Structure non trouvée');
    }

    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    // Si l'abonnement existe avec le même provider, retourner le customerId
    if (
      subscription?.externalCustomerId &&
      subscription.paymentProvider === provider
    ) {
      return subscription.externalCustomerId;
    }

    // Rétrocompatibilité avec Stripe
    if (provider === PaymentProvider.STRIPE && subscription?.stripeCustomerId) {
      return subscription.stripeCustomerId;
    }

    // Créer un nouveau client via la passerelle
    const gateway = this.paymentService.getGateway(provider);
    const customer = await gateway.createCustomer({
      email: user.email,
      name: user.legalName,
      phone: user.phone,
      metadata: {
        userId: userId.toString(),
        structureType: user.structureType || '',
        country: user.country || '',
      },
    });

    this.logger.log(
      `✅ Client ${provider} créé: ${customer.customerId} pour structure ${userId}`,
    );
    return customer.customerId;
  }

  // ========== GESTION DES ABONNEMENTS MENSUELS ==========

  async createSubscription(
    userId: number,
    planType: PlanType,
    provider: PaymentProvider = PaymentProvider.STRIPE,
  ): Promise<{ subscription: Subscription; clientSecret?: string }> {
    const existingSubscription = await this.subscriptionRepo.findOne({
      where: { userId, status: SubscriptionStatus.ACTIVE },
    });

    if (existingSubscription) {
      throw new BadRequestException('Un abonnement actif existe déjà');
    }

    if (planType === PlanType.FREE) {
      return this.createFreeSubscription(userId);
    }

    const gateway = this.paymentService.getGateway(provider);
    const customerId = await this.getOrCreateCustomer(userId, provider);
    const priceId = gateway.getPriceId(planType);

    const subscriptionResult = await gateway.createSubscription({
      customerId,
      planType,
      priceId,
      userId,
      trialDays: 14,
    });

    const planConfig = PLAN_CONFIGS[planType];
    const subscription = this.subscriptionRepo.create({
      userId,
      paymentProvider: provider,
      externalCustomerId: customerId,
      externalSubscriptionId: subscriptionResult.subscriptionId,
      externalPriceId: priceId,
      // Rétrocompatibilité Stripe
      ...(provider === PaymentProvider.STRIPE && {
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscriptionResult.subscriptionId,
        stripePriceId: priceId,
      }),
      planType,
      status: gateway.mapStatus(
        subscriptionResult.status,
      ) as SubscriptionStatus,
      ...planConfig,
      currentPeriodStart: subscriptionResult.currentPeriodStart,
      currentPeriodEnd: subscriptionResult.currentPeriodEnd,
    });

    const savedSubscription = await this.subscriptionRepo.save(subscription);

    return {
      subscription: savedSubscription,
      clientSecret: subscriptionResult.clientSecret,
    };
  }

  private async createFreeSubscription(
    userId: number,
  ): Promise<{ subscription: Subscription }> {
    const existingSubscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    const planConfig = PLAN_CONFIGS[PlanType.FREE];
    const now = new Date();
    const nextPeriodEnd = new Date(now.getTime() + BILLING_PERIOD_MS);

    if (existingSubscription) {
      Object.assign(existingSubscription, {
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        ...planConfig,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
      });
      return {
        subscription: await this.subscriptionRepo.save(existingSubscription),
      };
    }

    const subscription = this.subscriptionRepo.create({
      userId,
      planType: PlanType.FREE,
      status: SubscriptionStatus.ACTIVE,
      ...planConfig,
      currentPeriodStart: now,
      currentPeriodEnd: nextPeriodEnd,
    });

    return { subscription: await this.subscriptionRepo.save(subscription) };
  }

  async createCheckoutSession(
    userId: number,
    planType: PlanType,
    provider?: PaymentProvider,
  ): Promise<{ url: string }> {
    if (planType === PlanType.FREE) {
      throw new BadRequestException(
        'Le plan gratuit ne nécessite pas de paiement',
      );
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Structure non trouvée');
    }

    // Sélectionner le provider (par défaut selon la région)
    const selectedProvider =
      provider || this.paymentService.getDefaultGateway(user.country).provider;
    const gateway = this.paymentService.getGateway(selectedProvider);

    const customerId = await this.getOrCreateCustomer(userId, selectedProvider);
    const priceId = gateway.getPriceId(planType);
    const planConfig = PLAN_CONFIGS[planType];

    const appUrl =
      this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    const successUrl = `${appUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}&provider=${selectedProvider}`;
    const cancelUrl = `${appUrl}/subscription/cancel`;

    const session = await gateway.createCheckoutSession({
      customerId,
      planType,
      amount: planConfig.monthlyPriceCents,
      currency: planConfig.currency,
      userId,
      successUrl,
      cancelUrl,
    });

    return { url: session.url };
  }

  async getSubscription(userId: number): Promise<Subscription | null> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
      relations: ['user'],
    });

    if (!subscription) {
      return null;
    }

    return this.enforceExpiredManualPlanReset(subscription);
  }

  async getOrCreateDefaultSubscription(userId: number): Promise<Subscription> {
    let subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      const result = await this.createFreeSubscription(userId);
      subscription = result.subscription;
    }

    return this.enforceExpiredManualPlanReset(subscription);
  }

  async changePlan(
    userId: number,
    newPlanType: PlanType,
  ): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      throw new NotFoundException('Aucun abonnement trouvé');
    }

    if (newPlanType === PlanType.FREE) {
      const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
      if (subscription.externalSubscriptionId) {
        const gateway = this.paymentService.getGateway(provider);
        await gateway.cancelSubscription({
          subscriptionId: subscription.externalSubscriptionId,
          immediately: true,
        });
      }
      const planConfig = PLAN_CONFIGS[PlanType.FREE];
      Object.assign(subscription, {
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        externalSubscriptionId: undefined,
        externalPriceId: undefined,
        stripeSubscriptionId: undefined,
        stripePriceId: undefined,
        ...planConfig,
      });
      return this.subscriptionRepo.save(subscription);
    }

    if (
      subscription.planType === PlanType.FREE ||
      !subscription.externalSubscriptionId
    ) {
      const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
      const result = await this.createSubscription(
        userId,
        newPlanType,
        provider,
      );
      return result.subscription;
    }

    const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
    const gateway = this.paymentService.getGateway(provider);
    const newPriceId = gateway.getPriceId(newPlanType);

    await gateway.updateSubscription({
      subscriptionId: subscription.externalSubscriptionId!,
      newPriceId,
    });

    const planConfig = PLAN_CONFIGS[newPlanType];
    Object.assign(subscription, {
      planType: newPlanType,
      externalPriceId: newPriceId,
      ...(provider === PaymentProvider.STRIPE && { stripePriceId: newPriceId }),
      ...planConfig,
    });

    return this.subscriptionRepo.save(subscription);
  }

  async cancelSubscription(
    userId: number,
    immediately: boolean = false,
  ): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      throw new NotFoundException('Aucun abonnement trouvé');
    }

    if (subscription.planType === PlanType.FREE) {
      throw new BadRequestException("Impossible d'annuler le plan gratuit");
    }

    if (!subscription.externalSubscriptionId) {
      throw new NotFoundException('Aucun abonnement actif');
    }

    const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
    const gateway = this.paymentService.getGateway(provider);

    await gateway.cancelSubscription({
      subscriptionId: subscription.externalSubscriptionId,
      immediately,
    });

    if (immediately) {
      subscription.status = SubscriptionStatus.CANCELED;
      subscription.canceledAt = new Date();

      const freeConfig = PLAN_CONFIGS[PlanType.FREE];
      Object.assign(subscription, {
        planType: PlanType.FREE,
        ...freeConfig,
      });
    } else {
      subscription.canceledAt = subscription.currentPeriodEnd;
    }

    return this.subscriptionRepo.save(subscription);
  }

  async reactivateSubscription(userId: number): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription || !subscription.externalSubscriptionId) {
      throw new NotFoundException('Aucun abonnement trouvé');
    }

    // Note: La réactivation dépend du provider
    // Pour Stripe, on peut annuler l'annulation
    // Pour d'autres providers, cela peut nécessiter une recréation
    const provider = subscription.paymentProvider || PaymentProvider.STRIPE;

    if (provider === PaymentProvider.STRIPE) {
      const gateway = this.paymentService.getGateway(provider) as any;
      // Stripe permet de réactiver en mettant cancel_at_period_end à false
      // Pour les autres providers, cette fonctionnalité peut varier
      if (gateway.stripe) {
        await gateway.stripe.subscriptions.update(
          subscription.externalSubscriptionId,
          {
            cancel_at_period_end: false,
          },
        );
      }
    }

    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.canceledAt = undefined;

    return this.subscriptionRepo.save(subscription);
  }

  // ========== PORTAIL CLIENT ==========

  async createCustomerPortalSession(userId: number): Promise<{ url: string }> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription?.externalCustomerId) {
      throw new NotFoundException('Aucun compte de facturation trouvé');
    }

    const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
    const gateway = this.paymentService.getGateway(provider);

    const appUrl =
      this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    const returnUrl = `${appUrl}/settings/billing`;

    const session = await gateway.createPortalSession({
      customerId: subscription.externalCustomerId,
      returnUrl,
    });

    return { url: session.url };
  }

  // ========== WEBHOOKS STRIPE ==========

  async handleProviderWebhook(
    provider: PaymentProvider,
    event: Stripe.Event | WebhookEvent,
  ): Promise<void> {
    const eventType = (event as any)?.type || 'unknown';
    const eventId = (event as any)?.id || (event as any)?.data?.id || 'unknown';

    await this.logWebhookJournal({
      provider,
      eventType,
      eventId,
      stage: 'received',
      success: true,
      payload: (event as any)?.data || null,
    });

    try {
      if (provider === PaymentProvider.STRIPE) {
        await this.handleWebhook(event as Stripe.Event);
      } else {
        await this.handleExternalWebhook(provider, event as WebhookEvent);
      }

      await this.logWebhookJournal({
        provider,
        eventType,
        eventId,
        stage: 'processed',
        success: true,
      });
    } catch (error: any) {
      await this.logWebhookJournal({
        provider,
        eventType,
        eventId,
        stage: 'failed',
        success: false,
        errorMessage: error?.message || 'Webhook processing failed',
      });
      throw error;
    }
  }

  async handleWebhook(event: Stripe.Event): Promise<void> {
    this.logger.log(`📥 Webhook Stripe reçu: ${event.type}`);

    switch (event.type) {
      case 'customer.subscription.created':
        await this.handleSubscriptionCreated(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'customer.subscription.updated':
        await this.handleSubscriptionUpdate(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'customer.subscription.deleted':
        await this.handleSubscriptionDeleted(
          event.data.object as Stripe.Subscription,
        );
        break;

      case 'invoice.payment_succeeded':
        await this.handlePaymentSucceeded(event.data.object as Stripe.Invoice);
        break;

      case 'invoice.payment_failed':
        await this.handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      case 'checkout.session.completed':
        await this.handleCheckoutCompleted(
          event.data.object as Stripe.Checkout.Session,
        );
        break;

      default:
        this.logger.debug(`Webhook non géré: ${event.type}`);
    }
  }

  private async handleExternalWebhook(
    provider: PaymentProvider,
    event: WebhookEvent,
  ): Promise<void> {
    const type = String(event.type || '').toLowerCase();
    const data: any = event.data || {};
    const metadata = event.metadata || data.metadata || {};

    const providerGateway = this.paymentService.getGateway(provider);

    const externalSubscriptionId =
      data.subscription_id ||
      data.subscriptionId ||
      data.subscription ||
      data.id ||
      data.resource?.id;
    const customerId =
      data.customer_email ||
      data.customerId ||
      data.customer ||
      data.subscriber?.email_address ||
      data.resource?.subscriber?.email_address;

    const metadataUserId = Number(
      metadata.userId || data.custom_id || data.userId || 0,
    );

    const providerStatus =
      data.status ||
      data.subscription_status ||
      data.resource?.status ||
      event.type;

    let subscription: Subscription | null = null;

    if (externalSubscriptionId) {
      subscription = await this.subscriptionRepo.findOne({
        where: { externalSubscriptionId: String(externalSubscriptionId) },
      });
    }

    if (!subscription && customerId) {
      subscription = await this.subscriptionRepo.findOne({
        where: { externalCustomerId: String(customerId) },
      });
    }

    if (!subscription && metadataUserId > 0) {
      subscription = await this.subscriptionRepo.findOne({
        where: { userId: metadataUserId },
      });
    }

    const requestedPlan = this.parsePlanType(
      String(metadata.planType || data.planType || '').toLowerCase(),
    );

    if (!subscription && metadataUserId > 0) {
      const existingUser = await this.userRepo.findOne({
        where: { id: metadataUserId },
      });

      if (!existingUser) {
        this.logger.warn(
          `Webhook ${provider} ignoré: user ${metadataUserId} introuvable`,
        );
        return;
      }

      const targetPlan = requestedPlan || PlanType.STARTER;
      const planConfig = PLAN_CONFIGS[targetPlan];

      subscription = this.subscriptionRepo.create({
        userId: metadataUserId,
        paymentProvider: provider,
        externalCustomerId: customerId ? String(customerId) : undefined,
        externalSubscriptionId: externalSubscriptionId
          ? String(externalSubscriptionId)
          : undefined,
        planType: targetPlan,
        status: providerGateway.mapStatus(
          String(providerStatus),
        ) as SubscriptionStatus,
        ...planConfig,
      });
    }

    if (!subscription) {
      this.logger.warn(
        `Webhook ${provider} ignoré: abonnement introuvable (type=${event.type}, externalSubscriptionId=${externalSubscriptionId || 'N/A'})`,
      );
      return;
    }

    subscription.paymentProvider = provider;
    if (externalSubscriptionId) {
      subscription.externalSubscriptionId = String(externalSubscriptionId);
    }
    if (customerId) {
      subscription.externalCustomerId = String(customerId);
    }

    if (requestedPlan) {
      const planConfig = PLAN_CONFIGS[requestedPlan];
      subscription.planType = requestedPlan;
      Object.assign(subscription, planConfig);
    }

    const mappedStatus = providerGateway.mapStatus(String(providerStatus));
    subscription.status = mappedStatus as SubscriptionStatus;

    const startRaw =
      data.current_period_start ||
      data.period_start ||
      data.billing_info?.last_payment?.time ||
      data.created_at ||
      data.createdAt;
    const endRaw =
      data.current_period_end ||
      data.period_end ||
      data.next_payment_date ||
      data.billing_info?.next_billing_time;

    const parsedStart = this.tryParseDate(startRaw);
    const parsedEnd = this.tryParseDate(endRaw);

    if (parsedStart) subscription.currentPeriodStart = parsedStart;
    if (parsedEnd) subscription.currentPeriodEnd = parsedEnd;

    if (
      type.includes('cancel') ||
      type.includes('delete') ||
      type.includes('expire') ||
      mappedStatus === SubscriptionStatus.CANCELED
    ) {
      subscription.canceledAt = new Date();
    }

    if (
      type.includes('payment_failed') ||
      type.includes('failed') ||
      type.includes('past_due')
    ) {
      subscription.status = SubscriptionStatus.PAST_DUE;
    }

    if (
      type.includes('payment_succeeded') ||
      type.includes('charge.completed') ||
      type.includes('completed')
    ) {
      subscription.status = SubscriptionStatus.ACTIVE;
      subscription.canceledAt = undefined;
    }

    await this.subscriptionRepo.save(subscription);
    this.logger.log(
      `✅ Webhook ${provider} traité: subscription ${subscription.id}, status=${subscription.status}`,
    );
  }

  private parsePlanType(raw: string): PlanType | null {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) return null;

    const mapping: Record<string, PlanType> = {
      free: PlanType.FREE,
      starter: PlanType.STARTER,
      professional: PlanType.PROFESSIONAL,
      enterprise: PlanType.ENTERPRISE,
      pro: PlanType.PROFESSIONAL,
    };

    return mapping[normalized] || null;
  }

  private tryParseDate(value: unknown): Date | undefined {
    if (!value) return undefined;

    // Formats possibles: ISO string, unix seconds, unix millis
    if (typeof value === 'number') {
      const millis = value < 10_000_000_000 ? value * 1000 : value;
      const date = new Date(millis);
      return Number.isNaN(date.getTime()) ? undefined : date;
    }

    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return undefined;
    return date;
  }

  private async logWebhookJournal(input: {
    provider: PaymentProvider;
    eventType: string;
    eventId: string;
    stage: 'received' | 'processed' | 'failed';
    success: boolean;
    errorMessage?: string;
    payload?: any;
  }): Promise<void> {
    try {
      const entry = this.auditLogRepo.create({
        action: input.success
          ? AuditAction.UPDATE
          : AuditAction.SECURITY_VIOLATION,
        resourceType: AuditResourceType.SYSTEM,
        resourceId: `payment-webhook:${input.provider}:${input.eventId}`,
        endpoint: `/subscriptions/webhook/${input.provider}`,
        httpMethod: 'POST',
        success: input.success,
        errorMessage: input.errorMessage,
        metadata: {
          category: 'payment_webhook',
          provider: input.provider,
          eventType: input.eventType,
          eventId: input.eventId,
          stage: input.stage,
          payloadPreview: input.payload
            ? JSON.stringify(input.payload).slice(0, 1200)
            : null,
        },
      });
      await this.auditLogRepo.save(entry);
    } catch (error: any) {
      this.logger.warn(
        `Impossible d'écrire le journal webhook (${input.provider}/${input.eventType}): ${error?.message || error}`,
      );
    }
  }

  private async handleSubscriptionCreated(
    stripeSubscription: Stripe.Subscription,
  ): Promise<void> {
    const userId = stripeSubscription.metadata?.userId;
    const planType = stripeSubscription.metadata?.planType as PlanType;

    if (!userId) {
      this.logger.warn('userId manquant dans les métadonnées');
      return;
    }

    let subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
    });

    if (subscription) {
      this.logger.debug(`Abonnement ${stripeSubscription.id} existe déjà`);
      return;
    }

    subscription = await this.subscriptionRepo.findOne({
      where: { userId: parseInt(userId) },
    });

    const planConfig = PLAN_CONFIGS[planType || PlanType.STARTER];

    if (subscription) {
      Object.assign(subscription, {
        stripeSubscriptionId: stripeSubscription.id,
        stripePriceId: stripeSubscription.items.data[0]?.price.id,
        planType: planType || PlanType.STARTER,
        status: this.mapStripeStatus(stripeSubscription.status),
        ...planConfig,
        currentPeriodStart: new Date(
          (stripeSubscription as any).current_period_start * 1000,
        ),
        currentPeriodEnd: new Date(
          (stripeSubscription as any).current_period_end * 1000,
        ),
      });
    } else {
      subscription = this.subscriptionRepo.create({
        userId: parseInt(userId),
        stripeSubscriptionId: stripeSubscription.id,
        stripeCustomerId: stripeSubscription.customer as string,
        stripePriceId: stripeSubscription.items.data[0]?.price.id,
        planType: planType || PlanType.STARTER,
        status: this.mapStripeStatus(stripeSubscription.status),
        ...planConfig,
        currentPeriodStart: new Date(
          (stripeSubscription as any).current_period_start * 1000,
        ),
        currentPeriodEnd: new Date(
          (stripeSubscription as any).current_period_end * 1000,
        ),
      });
    }

    await this.subscriptionRepo.save(subscription);
    this.logger.log(`✅ Abonnement créé: ${subscription.id}`);
  }

  private async handleSubscriptionUpdate(
    stripeSubscription: Stripe.Subscription,
  ): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
    });

    if (!subscription) {
      this.logger.warn(`Abonnement non trouvé: ${stripeSubscription.id}`);
      return;
    }

    subscription.status = this.mapStripeStatus(stripeSubscription.status);
    subscription.currentPeriodStart = new Date(
      (stripeSubscription as any).current_period_start * 1000,
    );
    subscription.currentPeriodEnd = new Date(
      (stripeSubscription as any).current_period_end * 1000,
    );

    if (stripeSubscription.canceled_at) {
      subscription.canceledAt = new Date(stripeSubscription.canceled_at * 1000);
    } else {
      subscription.canceledAt = undefined;
    }

    await this.subscriptionRepo.save(subscription);
    this.logger.log(`✅ Abonnement mis à jour: ${subscription.id}`);
  }

  private async handleSubscriptionDeleted(
    stripeSubscription: Stripe.Subscription,
  ): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
    });

    if (subscription) {
      const freeConfig = PLAN_CONFIGS[PlanType.FREE];
      Object.assign(subscription, {
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        stripeSubscriptionId: undefined,
        stripePriceId: undefined,
        canceledAt: new Date(),
        ...freeConfig,
      });
      await this.subscriptionRepo.save(subscription);
      this.logger.log(
        `✅ Abonnement annulé, retour au plan gratuit: ${subscription.id}`,
      );
    }
  }

  private async handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeCustomerId: invoice.customer as string },
    });

    if (subscription && subscription.status === SubscriptionStatus.PAST_DUE) {
      subscription.status = SubscriptionStatus.ACTIVE;
      await this.subscriptionRepo.save(subscription);
      this.logger.log(
        `✅ Paiement mensuel réussi, abonnement réactivé: ${subscription.id}`,
      );
    }
  }

  private async handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeCustomerId: invoice.customer as string },
    });

    if (subscription) {
      subscription.status = SubscriptionStatus.PAST_DUE;
      await this.subscriptionRepo.save(subscription);
      this.logger.warn(`⚠️ Paiement mensuel échoué: ${subscription.id}`);
    }
  }

  private async handleCheckoutCompleted(
    session: Stripe.Checkout.Session,
  ): Promise<void> {
    const userId = session.metadata?.userId;
    const planType = session.metadata?.planType as PlanType;

    if (!userId || !planType) {
      this.logger.warn('Métadonnées manquantes dans la session checkout');
      return;
    }

    this.logger.log(`✅ Checkout mensuel complété pour structure ${userId}`);
  }

  // ========== VÉRIFICATION DES LIMITES ==========

  async canAddStaff(userId: number, currentCount: number): Promise<boolean> {
    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return subscription.maxStaff === -1 || currentCount < subscription.maxStaff;
  }

  async canAddPatient(userId: number, currentCount: number): Promise<boolean> {
    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return (
      subscription.maxPatients === -1 || currentCount < subscription.maxPatients
    );
  }

  async checkLimits(
    userId: number,
    type:
      | 'staff'
      | 'patients'
      | 'consultations'
      | 'hospitalizations'
      | 'surgeries',
    currentCount: number,
  ): Promise<void> {
    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return;
    }
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (!subscription.isActive()) {
      throw new ForbiddenException('Abonnement inactif ou expiré');
    }

    // 🎯 PÉRIODE D'ESSAI: Accès illimité à tous les modules (sauf IA qui est géré séparément par quota)
    if (subscription.isTrialing()) {
      return; // Bypass toutes les limites en phase d'essai
    }

    let limit: number;
    let limitName: string;

    switch (type) {
      case 'staff':
        limit = subscription.maxStaff;
        limitName = 'membres du personnel';
        break;
      case 'patients':
        limit = subscription.maxPatients;
        limitName = 'patients';
        break;
      case 'consultations':
        limit = subscription.maxMonthlyConsultations;
        limitName = 'consultations ce mois';
        break;
      case 'hospitalizations':
        limit = subscription.maxActiveHospitalizations;
        limitName = 'hospitalisations actives';
        break;
      case 'surgeries':
        limit = subscription.maxMonthlySurgeries;
        limitName = 'actes chirurgicaux ce mois';
        break;
    }

    if (limit !== -1 && currentCount >= limit) {
      throw new ForbiddenException(
        `[QUOTA_EXCEEDED:${type}] Limite mensuelle atteinte : ${limit} ${limitName}. Passez à un plan supérieur pour débloquer cette fonctionnalité.`,
      );
    }
  }

  /**
   * Vérifier si une structure peut créer une nouvelle hospitalisation
   */
  async canCreateHospitalization(
    userId: number,
    currentActiveCount: number,
  ): Promise<boolean> {
    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return (
      subscription.maxActiveHospitalizations === -1 ||
      currentActiveCount < subscription.maxActiveHospitalizations
    );
  }

  /**
   * Vérifier si une structure peut créer un nouvel acte chirurgical
   */
  async canCreateSurgery(
    userId: number,
    currentMonthlyCount: number,
  ): Promise<boolean> {
    if (await this.isQuotaExemptForLegacyUser(userId)) {
      return true;
    }
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return (
      subscription.maxMonthlySurgeries === -1 ||
      currentMonthlyCount < subscription.maxMonthlySurgeries
    );
  }

  /**
   * Vérifier si l'analyse IA est disponible pour les suivis d'hospitalisation
   */
  async canUseIAAnalysis(userId: number): Promise<boolean> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    return subscription.isActive() && subscription.hasIAFeatures;
  }

  getPlansInfo() {
    return [
      {
        type: PlanType.FREE,
        name: 'Gratuit',
        description: 'Pour démarrer',
        monthlyPrice: 0,
        currency: 'USD',
        features: [
          'Patients (nouveaux): 30',
          'Consultations (nouvelles): 60',
          "Suivi d'hospitalisation: 30",
          '10 analyses IA consultation/mois',
          '5 analyses IA suivi/mois',
          'Support email',
        ],
        limits: PLAN_CONFIGS[PlanType.FREE],
      },
      {
        type: PlanType.STARTER,
        name: 'Start',
        description: 'Pour les petites structures',
        monthlyPrice: 30,
        currency: 'USD',
        features: [
          'Patients (nouveaux): 100',
          'Consultations (nouvelles): 200',
          "Suivi d'hospitalisation: 100",
          '100 analyses IA consultation/mois',
          '50 analyses IA suivi/mois',
          'Rapports avancés',
          'Support prioritaire',
        ],
        limits: PLAN_CONFIGS[PlanType.STARTER],
      },
      {
        type: PlanType.PROFESSIONAL,
        name: 'Pro',
        description: 'Pour les cliniques',
        monthlyPrice: 50,
        currency: 'USD',
        popular: true,
        features: [
          'Patients (nouveaux): 300',
          'Consultations (nouvelles): 600',
          "Suivi d'hospitalisation: 300",
          '300 analyses IA consultation/mois',
          '150 analyses IA suivi/mois',
          'Multi-départements',
          'Rapports avancés',
          'Gestion des plannings',
          'Support téléphonique',
        ],
        limits: PLAN_CONFIGS[PlanType.PROFESSIONAL],
      },
      {
        type: PlanType.ENTERPRISE,
        name: 'Entreprise',
        description: 'Pour les hôpitaux',
        monthlyPrice: 100,
        currency: 'USD',
        features: [
          'Patients (nouveaux): illimité',
          'Consultations (nouvelles): illimité',
          "Suivi d'hospitalisation: illimité",
          'Analyses IA illimitées',
          'Accès API',
          'Support dédié 24/7',
          'Formation incluse',
        ],
        limits: PLAN_CONFIGS[PlanType.ENTERPRISE],
      },
    ];
  }

  // ========== WEBHOOKS (GÉNÉRIQUES) ==========
  // Note: Les webhooks sont gérés par provider dans le contrôleur

  private mapStripeStatus(stripeStatus: string): SubscriptionStatus {
    const statusMap: Record<string, SubscriptionStatus> = {
      active: SubscriptionStatus.ACTIVE,
      trialing: SubscriptionStatus.ACTIVE,
      past_due: SubscriptionStatus.PAST_DUE,
      canceled: SubscriptionStatus.CANCELED,
      unpaid: SubscriptionStatus.PAST_DUE,
      incomplete: SubscriptionStatus.PAST_DUE,
      incomplete_expired: SubscriptionStatus.CANCELED,
    };
    return statusMap[stripeStatus] || SubscriptionStatus.ACTIVE;
  }

  /**
   * Activer un plan payant pour l'utilisateur (après période d'essai)
   * @param userId ID de la structure
   * @param planType Plan à activer (starter/professional/enterprise)
   */
  async activatePlanForUser(
    userId: number,
    planType: 'starter' | 'professional' | 'enterprise',
  ) {
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (subscription.status !== SubscriptionStatus.TRIALING) {
      throw new BadRequestException(
        "Seules les structures en période d'essai peuvent activer un plan.",
      );
    }

    // Appliquer les limites du plan sélectionné
    const planLimits = this.getPlanConfigByType(planType as PlanType);
    if (!planLimits) {
      throw new BadRequestException('Plan invalide.');
    }

    subscription.planType = planType as PlanType;
    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.maxStaff = planLimits.staff;
    subscription.maxPatients = planLimits.patients;
    subscription.maxMonthlyConsultations = planLimits.consultations;
    subscription.maxActiveHospitalizations = planLimits.hospitalizations;
    subscription.maxMonthlySurgeries = planLimits.surgeries;
    subscription.hasIAFeatures = planLimits.ia;
    subscription.hasAdvancedReports = planLimits.reports;
    subscription.hasMultiDepartment = planLimits.multiDept;
    subscription.hasScheduleAccess = planLimits.schedule;
    subscription.currentPeriodStart = new Date();
    subscription.currentPeriodEnd = new Date(
      subscription.currentPeriodStart.getTime() + BILLING_PERIOD_MS,
    );

    await this.subscriptionRepo.save(subscription);

    return {
      ok: true,
      message: `Plan ${planType} activé avec succès.`,
      subscription: {
        id: subscription.id,
        planType: subscription.planType,
        status: subscription.status,
        limits: {
          maxStaff: subscription.maxStaff,
          maxPatients: subscription.maxPatients,
          maxMonthlyConsultations: subscription.maxMonthlyConsultations,
          maxActiveHospitalizations: subscription.maxActiveHospitalizations,
          maxMonthlySurgeries: subscription.maxMonthlySurgeries,
        },
        features: {
          hasIA: subscription.hasIAFeatures,
          hasReports: subscription.hasAdvancedReports,
          hasMultiDept: subscription.hasMultiDepartment,
          hasSchedule: subscription.hasScheduleAccess,
        },
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
      },
    };
  }

  /**
   * Récupérer la configuration d'un plan par type
   */
  private getPlanConfigByType(planType: PlanType): any | null {
    const configs: Record<PlanType, any> = {
      [PlanType.FREE]: {
        staff: -1,
        patients: 30,
        consultations: 60,
        hospitalizations: 30,
        surgeries: -1,
        ia: true,
        reports: false,
        multiDept: false,
        schedule: false,
      },
      [PlanType.STARTER]: {
        staff: -1,
        patients: 100,
        consultations: 200,
        hospitalizations: 100,
        surgeries: -1,
        ia: true,
        reports: true,
        multiDept: false,
        schedule: false,
      },
      [PlanType.PROFESSIONAL]: {
        staff: -1,
        patients: 300,
        consultations: 600,
        hospitalizations: 300,
        surgeries: -1,
        ia: true,
        reports: true,
        multiDept: true,
        schedule: true,
      },
      [PlanType.ENTERPRISE]: {
        staff: -1,
        patients: -1,
        consultations: -1,
        hospitalizations: -1,
        surgeries: -1,
        ia: true,
        reports: true,
        multiDept: true,
        schedule: true,
      },
    };
    return configs[planType] || null;
  }

  /**
   * Quotas appliqués uniquement aux nouvelles inscriptions.
   * Les comptes plus anciens que la date de bascule sont exemptés.
   *
   * Configurable via QUOTA_ENFORCEMENT_START_DATE (ISO date),
   * ex: 2026-03-16 ou 2026-03-16T00:00:00Z
   */
  async isQuotaExemptForLegacyUser(userId: number): Promise<boolean> {
    const rawCutoff =
      this.configService.get<string>('QUOTA_ENFORCEMENT_START_DATE') ||
      '2026-03-16T00:00:00Z';
    const cutoff = new Date(rawCutoff);
    if (Number.isNaN(cutoff.getTime())) {
      return false;
    }

    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'createdAt'],
    });

    if (!user?.createdAt) {
      return false;
    }

    return user.createdAt < cutoff;
  }

  /**
   * Traite en lot les abonnements manuels expirés et les rétrograde vers FREE.
   * Utilisé par la tâche planifiée pour éviter de dépendre d'une requête utilisateur.
   */
  async processExpiredManualSubscriptions(
    limit: number = 1000,
    dryRun: boolean = false,
  ): Promise<{
    checked: number;
    downgraded: number;
  }> {
    const safeLimit = Math.min(Math.max(Number(limit || 1000), 1), 5000);
    const now = new Date();

    const candidates = await this.findExpiredManualSubscriptionCandidates(
      now,
      safeLimit,
    );

    if (dryRun) {
      return {
        checked: candidates.length,
        downgraded: candidates.length,
      };
    }

    let downgraded = 0;
    for (const subscription of candidates) {
      const beforePlan = subscription.planType;
      const updated = await this.enforceExpiredManualPlanReset(
        subscription,
        now,
      );
      if (beforePlan !== PlanType.FREE && updated.planType === PlanType.FREE) {
        downgraded += 1;
      }
    }

    return {
      checked: candidates.length,
      downgraded,
    };
  }

  private async findExpiredManualSubscriptionCandidates(
    now: Date,
    limit: number,
  ): Promise<Subscription[]> {
    return this.subscriptionRepo
      .createQueryBuilder('s')
      .where('s.planType != :freePlan', { freePlan: PlanType.FREE })
      .andWhere('s.currentPeriodEnd IS NOT NULL')
      .andWhere('s.currentPeriodEnd <= :now', { now })
      .andWhere(
        '(s.externalSubscriptionId IS NULL OR s.externalSubscriptionId = :empty)',
        {
          empty: '',
        },
      )
      .andWhere(
        '(s.stripeSubscriptionId IS NULL OR s.stripeSubscriptionId = :empty)',
        {
          empty: '',
        },
      )
      .orderBy('s.currentPeriodEnd', 'ASC')
      .limit(limit)
      .getMany();
  }

  private async enforceExpiredManualPlanReset(
    subscription: Subscription,
    referenceNow: Date = new Date(),
  ): Promise<Subscription> {
    if (
      !subscription.currentPeriodEnd ||
      subscription.planType === PlanType.FREE
    ) {
      return subscription;
    }

    const now = referenceNow;
    if (subscription.currentPeriodEnd.getTime() > now.getTime()) {
      return subscription;
    }

    const hasAutomaticRenewal = Boolean(
      subscription.externalSubscriptionId || subscription.stripeSubscriptionId,
    );

    // Si un abonnement externe existe, le renouvellement est piloté par le provider.
    // On évite une rétrogradation agressive ici.
    if (hasAutomaticRenewal) {
      return subscription;
    }

    const freeConfig = PLAN_CONFIGS[PlanType.FREE];
    const nextPeriodEnd = new Date(now.getTime() + BILLING_PERIOD_MS);

    Object.assign(subscription, {
      planType: PlanType.FREE,
      status: SubscriptionStatus.ACTIVE,
      externalSubscriptionId: undefined,
      externalPriceId: undefined,
      stripeSubscriptionId: undefined,
      stripePriceId: undefined,
      ...freeConfig,
      currentPeriodStart: now,
      currentPeriodEnd: nextPeriodEnd,
    });

    this.logger.warn(
      `⏱️ Période expirée (30 jours) sans réabonnement pour user=${subscription.userId}. Rétrogradation automatique vers FREE.`,
    );

    return this.subscriptionRepo.save(subscription);
  }
}
