// src/payment/gateways/stripe.gateway.ts
// Gateway Stripe pour paiements par carte bancaire
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import {
  PaymentGatewayInterface,
  PaymentProvider,
  CreateCustomerParams,
  CreateCustomerResult,
  CreateCheckoutSessionParams,
  CreateCheckoutSessionResult,
  CreateSubscriptionParams,
  CreateSubscriptionResult,
  UpdateSubscriptionParams,
  CancelSubscriptionParams,
  CreatePortalSessionParams,
  CreatePortalSessionResult,
  WebhookEvent,
} from '../interfaces/payment-gateway.interface';
import {
  PlanType,
  SubscriptionStatus,
} from '../../subscription/subscription.entity';

@Injectable()
export class StripeGateway implements PaymentGatewayInterface {
  readonly provider = PaymentProvider.STRIPE;
  private readonly logger = new Logger(StripeGateway.name);
  private stripe: Stripe;

  constructor(private configService: ConfigService) {
    const secretKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (!secretKey) {
      this.logger.warn('⚠️ STRIPE_SECRET_KEY non configuré');
    }
    this.stripe = new Stripe(secretKey || 'sk_test_demo', {
      apiVersion: '2024-11-20.acacia' as any,
    });
  }

  async createCustomer(
    params: CreateCustomerParams,
  ): Promise<CreateCustomerResult> {
    const customer = await this.stripe.customers.create({
      email: params.email,
      name: params.name,
      phone: params.phone,
      metadata: params.metadata || {},
    });

    return {
      customerId: customer.id,
      email: customer.email || undefined,
    };
  }

  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CreateCheckoutSessionResult> {
    const priceId = this.getPriceId(params.planType);

    const session = await this.stripe.checkout.sessions.create({
      customer: params.customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      subscription_data: {
        trial_period_days: 14,
        metadata: {
          userId: params.userId.toString(),
          planType: params.planType,
        },
      },
      metadata: {
        userId: params.userId.toString(),
        planType: params.planType,
      },
    });

    return {
      sessionId: session.id,
      url: session.url!,
    };
  }

  async createSubscription(
    params: CreateSubscriptionParams,
  ): Promise<CreateSubscriptionResult> {
    const subscription = await this.stripe.subscriptions.create({
      customer: params.customerId,
      items: [{ price: params.priceId }],
      trial_period_days: params.trialDays || 14,
      payment_behavior: 'default_incomplete',
      payment_settings: {
        save_default_payment_method: 'on_subscription',
      },
      expand: ['latest_invoice.payment_intent'],
      metadata: {
        userId: params.userId.toString(),
        planType: params.planType,
      },
    });

    const invoice = subscription.latest_invoice as Stripe.Invoice;
    const paymentIntent = (invoice as any)
      ?.payment_intent as Stripe.PaymentIntent;

    return {
      subscriptionId: subscription.id,
      customerId: subscription.customer as string,
      status: subscription.status,
      currentPeriodStart: new Date(
        (subscription as any).current_period_start * 1000,
      ),
      currentPeriodEnd: new Date(
        (subscription as any).current_period_end * 1000,
      ),
      clientSecret: paymentIntent?.client_secret || undefined,
    };
  }

  async updateSubscription(params: UpdateSubscriptionParams): Promise<void> {
    const subscription = await this.stripe.subscriptions.retrieve(
      params.subscriptionId,
    );

    const itemId = subscription.items.data[0]?.id;
    if (!itemId) {
      throw new Error('Abonnement Stripe invalide');
    }

    await this.stripe.subscriptions.update(params.subscriptionId, {
      items: [
        {
          id: itemId,
          price: params.newPriceId,
        },
      ],
      proration_behavior: 'create_prorations',
    });
  }

  async cancelSubscription(params: CancelSubscriptionParams): Promise<void> {
    if (params.immediately) {
      await this.stripe.subscriptions.cancel(params.subscriptionId);
    } else {
      await this.stripe.subscriptions.update(params.subscriptionId, {
        cancel_at_period_end: true,
      });
    }
  }

  async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<CreatePortalSessionResult> {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });

    return {
      url: session.url,
    };
  }

  async verifyWebhook(payload: any, signature: string): Promise<WebhookEvent> {
    const webhookSecret = this.configService.get<string>(
      'STRIPE_WEBHOOK_SECRET',
    );
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET non configuré');
    }

    const event = this.stripe.webhooks.constructEvent(
      payload,
      signature,
      webhookSecret,
    );

    return {
      type: event.type,
      id: event.id,
      data: event.data.object,
      metadata: (event.data.object as any)?.metadata,
    };
  }

  getPriceId(planType: PlanType): string {
    const priceIds: Record<PlanType, string> = {
      [PlanType.FREE]: 'price_free',
      [PlanType.ESSENTIEL]:
        this.configService.get('STRIPE_PRICE_ESSENTIEL') ||
        'price_essentiel_monthly',
      [PlanType.STARTER]:
        this.configService.get('STRIPE_PRICE_STARTER') ||
        'price_starter_monthly',
      [PlanType.PROFESSIONAL]:
        this.configService.get('STRIPE_PRICE_PRO') || 'price_pro_monthly',
      [PlanType.PRO_PLUS]:
        this.configService.get('STRIPE_PRICE_PRO_PLUS') ||
        'price_pro_plus_monthly',
      [PlanType.ENTERPRISE]:
        this.configService.get('STRIPE_PRICE_ENTERPRISE') ||
        'price_enterprise_monthly',
    };

    return priceIds[planType];
  }

  mapStatus(providerStatus: string): string {
    const statusMap: Record<string, SubscriptionStatus> = {
      active: SubscriptionStatus.ACTIVE,
      canceled: SubscriptionStatus.CANCELED,
      past_due: SubscriptionStatus.PAST_DUE,
      unpaid: SubscriptionStatus.UNPAID,
      trialing: SubscriptionStatus.TRIALING,
      incomplete: SubscriptionStatus.INCOMPLETE,
      incomplete_expired: SubscriptionStatus.INCOMPLETE_EXPIRED,
      paused: SubscriptionStatus.CANCELED,
    };

    return statusMap[providerStatus] || SubscriptionStatus.INCOMPLETE;
  }
}
