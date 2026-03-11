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
import { PaymentProvider } from '../payment/interfaces/payment-gateway.interface';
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
    maxStaff: 3,
    maxPatients: 20,
    maxMonthlyConsultations: 40,
    maxActiveHospitalizations: 10,
    maxMonthlySurgeries: 10,
    hasIAFeatures: false,
    hasAdvancedReports: false,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: false,
    monthlyPriceCents: 0,
    currency: 'USD',
  },
  [PlanType.STARTER]: {
    maxStaff: 10,
    maxPatients: 100,
    maxMonthlyConsultations: 400,
    maxActiveHospitalizations: 100,
    maxMonthlySurgeries: 50,
    hasIAFeatures: false,
    hasAdvancedReports: true,
    hasMultiDepartment: false,
    hasApiAccess: false,
    hasScheduleAccess: false,
    monthlyPriceCents: 2900,
    currency: 'USD',
  },
  [PlanType.PROFESSIONAL]: {
    maxStaff: 70,
    maxPatients: 300,
    maxMonthlyConsultations: 1000,
    maxActiveHospitalizations: 300,
    maxMonthlySurgeries: 200,
    hasIAFeatures: true,
    hasAdvancedReports: true,
    hasMultiDepartment: true,
    hasApiAccess: false,
    hasScheduleAccess: true,
    monthlyPriceCents: 5900,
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
    monthlyPriceCents: 9900,
    currency: 'USD',
  },
};

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    @InjectRepository(Subscription)
    private subscriptionRepo: Repository<Subscription>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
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
    if (subscription?.externalCustomerId && subscription.paymentProvider === provider) {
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

    this.logger.log(`✅ Client ${provider} créé: ${customer.customerId} pour structure ${userId}`);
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
      status: gateway.mapStatus(subscriptionResult.status) as SubscriptionStatus,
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

  private async createFreeSubscription(userId: number): Promise<{ subscription: Subscription }> {
    const existingSubscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    const planConfig = PLAN_CONFIGS[PlanType.FREE];
    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    if (existingSubscription) {
      Object.assign(existingSubscription, {
        planType: PlanType.FREE,
        status: SubscriptionStatus.ACTIVE,
        ...planConfig,
        currentPeriodStart: now,
        currentPeriodEnd: nextMonth,
      });
      return { subscription: await this.subscriptionRepo.save(existingSubscription) };
    }

    const subscription = this.subscriptionRepo.create({
      userId,
      planType: PlanType.FREE,
      status: SubscriptionStatus.ACTIVE,
      ...planConfig,
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
    });

    return { subscription: await this.subscriptionRepo.save(subscription) };
  }

  async createCheckoutSession(
    userId: number,
    planType: PlanType,
    provider?: PaymentProvider,
  ): Promise<{ url: string }> {
    if (planType === PlanType.FREE) {
      throw new BadRequestException('Le plan gratuit ne nécessite pas de paiement');
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Structure non trouvée');
    }

    // Sélectionner le provider (par défaut selon la région)
    const selectedProvider = provider || this.paymentService.getDefaultGateway(user.country).provider;
    const gateway = this.paymentService.getGateway(selectedProvider);

    const customerId = await this.getOrCreateCustomer(userId, selectedProvider);
    const priceId = gateway.getPriceId(planType);
    const planConfig = PLAN_CONFIGS[planType];

    const appUrl = this.configService.get<string>('APP_URL') || 'http://localhost:3000';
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
    return this.subscriptionRepo.findOne({
      where: { userId },
      relations: ['user'],
    });
  }

  async getOrCreateDefaultSubscription(userId: number): Promise<Subscription> {
    let subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      const result = await this.createFreeSubscription(userId);
      subscription = result.subscription;
    }

    return subscription;
  }

  async changePlan(userId: number, newPlanType: PlanType): Promise<Subscription> {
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

    if (subscription.planType === PlanType.FREE || !subscription.externalSubscriptionId) {
      const provider = subscription.paymentProvider || PaymentProvider.STRIPE;
      const result = await this.createSubscription(userId, newPlanType, provider);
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

  async cancelSubscription(userId: number, immediately: boolean = false): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      throw new NotFoundException('Aucun abonnement trouvé');
    }

    if (subscription.planType === PlanType.FREE) {
      throw new BadRequestException('Impossible d\'annuler le plan gratuit');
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
        await gateway.stripe.subscriptions.update(subscription.externalSubscriptionId, {
          cancel_at_period_end: false,
        });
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

    const appUrl = this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    const returnUrl = `${appUrl}/settings/billing`;

    const session = await gateway.createPortalSession({
      customerId: subscription.externalCustomerId,
      returnUrl,
    });

    return { url: session.url };
  }

  // ========== WEBHOOKS STRIPE ==========

  async handleWebhook(event: Stripe.Event): Promise<void> {
    this.logger.log(`📥 Webhook Stripe reçu: ${event.type}`);

    switch (event.type) {
      case 'customer.subscription.created':
        await this.handleSubscriptionCreated(event.data.object as Stripe.Subscription);
        break;

      case 'customer.subscription.updated':
        await this.handleSubscriptionUpdate(event.data.object as Stripe.Subscription);
        break;

      case 'customer.subscription.deleted':
        await this.handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;

      case 'invoice.payment_succeeded':
        await this.handlePaymentSucceeded(event.data.object as Stripe.Invoice);
        break;

      case 'invoice.payment_failed':
        await this.handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      case 'checkout.session.completed':
        await this.handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      default:
        this.logger.debug(`Webhook non géré: ${event.type}`);
    }
  }

  private async handleSubscriptionCreated(stripeSubscription: Stripe.Subscription): Promise<void> {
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
        currentPeriodStart: new Date((stripeSubscription as any).current_period_start * 1000),
        currentPeriodEnd: new Date((stripeSubscription as any).current_period_end * 1000),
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
        currentPeriodStart: new Date((stripeSubscription as any).current_period_start * 1000),
        currentPeriodEnd: new Date((stripeSubscription as any).current_period_end * 1000),
      });
    }

    await this.subscriptionRepo.save(subscription);
    this.logger.log(`✅ Abonnement créé: ${subscription.id}`);
  }

  private async handleSubscriptionUpdate(stripeSubscription: Stripe.Subscription): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: stripeSubscription.id },
    });

    if (!subscription) {
      this.logger.warn(`Abonnement non trouvé: ${stripeSubscription.id}`);
      return;
    }

    subscription.status = this.mapStripeStatus(stripeSubscription.status);
    subscription.currentPeriodStart = new Date((stripeSubscription as any).current_period_start * 1000);
    subscription.currentPeriodEnd = new Date((stripeSubscription as any).current_period_end * 1000);

    if (stripeSubscription.canceled_at) {
      subscription.canceledAt = new Date(stripeSubscription.canceled_at * 1000);
    } else {
      subscription.canceledAt = undefined;
    }

    await this.subscriptionRepo.save(subscription);
    this.logger.log(`✅ Abonnement mis à jour: ${subscription.id}`);
  }

  private async handleSubscriptionDeleted(stripeSubscription: Stripe.Subscription): Promise<void> {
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
      this.logger.log(`✅ Abonnement annulé, retour au plan gratuit: ${subscription.id}`);
    }
  }

  private async handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeCustomerId: invoice.customer as string },
    });

    if (subscription && subscription.status === SubscriptionStatus.PAST_DUE) {
      subscription.status = SubscriptionStatus.ACTIVE;
      await this.subscriptionRepo.save(subscription);
      this.logger.log(`✅ Paiement mensuel réussi, abonnement réactivé: ${subscription.id}`);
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

  private async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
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
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return subscription.maxStaff === -1 || currentCount < subscription.maxStaff;
  }

  async canAddPatient(userId: number, currentCount: number): Promise<boolean> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return subscription.maxPatients === -1 || currentCount < subscription.maxPatients;
  }

  async checkLimits(
    userId: number,
    type: 'staff' | 'patients' | 'consultations' | 'hospitalizations' | 'surgeries',
    currentCount: number,
  ): Promise<void> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);

    if (!subscription.isActive()) {
      throw new ForbiddenException('Abonnement inactif ou expiré');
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
        `Limite de votre plan mensuel atteinte: ${limit} ${limitName}. Passez à un plan supérieur.`,
      );
    }
  }

  /**
   * Vérifier si une structure peut créer une nouvelle hospitalisation
   */
  async canCreateHospitalization(userId: number, currentActiveCount: number): Promise<boolean> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return subscription.maxActiveHospitalizations === -1 || currentActiveCount < subscription.maxActiveHospitalizations;
  }

  /**
   * Vérifier si une structure peut créer un nouvel acte chirurgical
   */
  async canCreateSurgery(userId: number, currentMonthlyCount: number): Promise<boolean> {
    const subscription = await this.getOrCreateDefaultSubscription(userId);
    if (!subscription.isActive()) {
      return false;
    }
    return subscription.maxMonthlySurgeries === -1 || currentMonthlyCount < subscription.maxMonthlySurgeries;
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
          '3 membres du personnel',
          '50 patients',
          '100 consultations/mois',
          '5 hospitalisations actives',
          '10 actes chirurgicaux/mois',
          'Support email',
        ],
        limits: PLAN_CONFIGS[PlanType.FREE],
      },
      {
        type: PlanType.STARTER,
        name: 'Starter',
        description: 'Pour les petites structures',
        monthlyPrice: 29,
        currency: 'USD',
        features: [
          '10 membres du personnel',
          '500 patients',
          '1000 consultations/mois',
          '25 hospitalisations actives',
          '50 actes chirurgicaux/mois',
          'Rapports avancés',
          'Support prioritaire',
        ],
        limits: PLAN_CONFIGS[PlanType.STARTER],
      },
      {
        type: PlanType.PROFESSIONAL,
        name: 'Professionnel',
        description: 'Pour les cliniques',
        monthlyPrice: 99,
        currency: 'USD',
        popular: true,
        features: [
          '50 membres du personnel',
          '5000 patients',
          '10000 consultations/mois',
          '100 hospitalisations actives',
          '200 actes chirurgicaux/mois',
          'Analyse IA des suivis',
          'Multi-départements',
          'Rapports avancés',
          'Support téléphonique',
        ],
        limits: PLAN_CONFIGS[PlanType.PROFESSIONAL],
      },
      {
        type: PlanType.ENTERPRISE,
        name: 'Entreprise',
        description: 'Pour les hôpitaux',
        monthlyPrice: 299,
        currency: 'USD',
        features: [
          'Personnel illimité',
          'Patients illimités',
          'Consultations illimitées',
          'Hospitalisations illimitées',
          'Chirurgies illimitées',
          'Analyse IA complète',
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
      'active': SubscriptionStatus.ACTIVE,
      'trialing': SubscriptionStatus.ACTIVE,
      'past_due': SubscriptionStatus.PAST_DUE,
      'canceled': SubscriptionStatus.CANCELED,
      'unpaid': SubscriptionStatus.PAST_DUE,
      'incomplete': SubscriptionStatus.PAST_DUE,
      'incomplete_expired': SubscriptionStatus.CANCELED,
    };
    return statusMap[stripeStatus] || SubscriptionStatus.ACTIVE;
  }
}
