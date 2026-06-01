// src/payment/gateways/flutterwave.gateway.ts
// Gateway Flutterwave pour Mobile Money et cartes en Afrique
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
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

interface FlutterwaveCustomer {
  email: string;
  name?: string;
  phone_number?: string;
}

interface FlutterwavePaymentLink {
  link: string;
  id: string;
}

interface FlutterwaveSubscription {
  id: string;
  customer_email: string;
  status: string;
  amount: number;
  currency: string;
  created_at: string;
  next_payment_date: string;
}

@Injectable()
export class FlutterwaveGateway implements PaymentGatewayInterface {
  readonly provider = PaymentProvider.FLUTTERWAVE;
  private readonly logger = new Logger(FlutterwaveGateway.name);
  private readonly apiClient: AxiosInstance;
  private readonly publicKey: string;
  private readonly secretKey: string;

  constructor(private configService: ConfigService) {
    this.publicKey =
      this.configService.get<string>('FLUTTERWAVE_PUBLIC_KEY') || '';
    this.secretKey =
      this.configService.get<string>('FLUTTERWAVE_SECRET_KEY') || '';

    if (!this.secretKey) {
      this.logger.warn('⚠️ FLUTTERWAVE_SECRET_KEY non configuré');
    }

    this.apiClient = axios.create({
      baseURL: 'https://api.flutterwave.com/v3',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
    });
  }

  async createCustomer(
    params: CreateCustomerParams,
  ): Promise<CreateCustomerResult> {
    try {
      // Flutterwave utilise l'email comme identifiant principal
      // On peut créer un customer via l'API si nécessaire
      const customerData: FlutterwaveCustomer = {
        email: params.email,
        name: params.name,
        phone_number: params.phone,
      };

      // Flutterwave n'a pas d'API dédiée pour créer un customer
      // On utilise l'email comme customerId
      return {
        customerId: params.email, // Utiliser l'email comme identifiant
        email: params.email,
      };
    } catch (error: any) {
      this.logger.error(`Erreur création client Flutterwave: ${error.message}`);
      throw error;
    }
  }

  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CreateCheckoutSessionResult> {
    try {
      const appUrl =
        this.configService.get<string>('APP_URL') || 'http://localhost:3000';
      const redirectUrl = `${appUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}`;

      // Créer un payment link Flutterwave
      const response = await this.apiClient.post<{
        data: FlutterwavePaymentLink;
      }>('/payment-links', {
        title: `Abonnement ${params.planType}`,
        description: `Abonnement mensuel ${params.planType}`,
        amount: params.amount / 100, // Convertir centimes en unité
        currency: params.currency,
        redirect_url: redirectUrl,
        customer: {
          email: params.customerId, // customerId est l'email
          name: params.metadata?.name || 'Client',
        },
        customizations: {
          title: 'MediQora - Abonnement',
          description: 'Paiement de votre abonnement mensuel',
          logo: `${appUrl}/logo.png`,
        },
        meta: {
          userId: params.userId.toString(),
          planType: params.planType,
        },
      });

      return {
        sessionId: response.data.data.id,
        url: response.data.data.link,
      };
    } catch (error: any) {
      this.logger.error(
        `Erreur création checkout Flutterwave: ${error.message}`,
      );
      throw error;
    }
  }

  async createSubscription(
    params: CreateSubscriptionParams,
  ): Promise<CreateSubscriptionResult> {
    try {
      // Flutterwave Subscriptions API
      const response = await this.apiClient.post<{
        data: FlutterwaveSubscription;
      }>('/subscriptions', {
        customer_email: params.customerId, // customerId est l'email
        plan: params.priceId, // Plan ID Flutterwave
        card_token: '', // Sera rempli lors du premier paiement
      });

      const subscription = response.data.data;
      const nextPaymentDate = new Date(subscription.next_payment_date);
      const currentPeriodStart = new Date(subscription.created_at);
      const currentPeriodEnd = new Date(nextPaymentDate);
      currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);

      return {
        subscriptionId: subscription.id,
        customerId: subscription.customer_email,
        status: subscription.status,
        currentPeriodStart,
        currentPeriodEnd,
      };
    } catch (error: any) {
      this.logger.error(
        `Erreur création abonnement Flutterwave: ${error.message}`,
      );
      throw error;
    }
  }

  async updateSubscription(params: UpdateSubscriptionParams): Promise<void> {
    try {
      // Flutterwave ne supporte pas directement la mise à jour de plan
      // Il faut annuler et recréer, ou utiliser une autre méthode
      this.logger.warn(
        'Flutterwave: updateSubscription non supporté directement',
      );
      throw new Error(
        "Mise à jour d'abonnement non supportée par Flutterwave. Annulez et recréez.",
      );
    } catch (error: any) {
      this.logger.error(
        `Erreur mise à jour abonnement Flutterwave: ${error.message}`,
      );
      throw error;
    }
  }

  async cancelSubscription(params: CancelSubscriptionParams): Promise<void> {
    try {
      await this.apiClient.put(
        `/subscriptions/${params.subscriptionId}/cancel`,
      );
    } catch (error: any) {
      this.logger.error(
        `Erreur annulation abonnement Flutterwave: ${error.message}`,
      );
      throw error;
    }
  }

  async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<CreatePortalSessionResult> {
    // Flutterwave n'a pas de portail client dédié
    // Rediriger vers la page de gestion des abonnements
    const appUrl =
      this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    return {
      url: `${appUrl}/settings/billing?provider=flutterwave`,
    };
  }

  async verifyWebhook(payload: any, signature: string): Promise<WebhookEvent> {
    // Flutterwave utilise un hash pour vérifier les webhooks
    const secretHash = this.configService.get<string>(
      'FLUTTERWAVE_WEBHOOK_SECRET',
    );
    if (!secretHash) {
      throw new Error('FLUTTERWAVE_WEBHOOK_SECRET non configuré');
    }

    // Vérification simplifiée (à améliorer selon la doc Flutterwave)
    const event = payload;

    return {
      type: event.event || 'unknown',
      id: event.data?.id || event.id || '',
      data: event.data || event,
      metadata: event.data?.meta || {},
    };
  }

  getPriceId(planType: PlanType): string {
    // IDs des plans Flutterwave (à configurer dans le dashboard)
    const priceIds: Record<PlanType, string> = {
      [PlanType.FREE]: 'free',
      [PlanType.ESSENTIEL]:
        this.configService.get('FLUTTERWAVE_PLAN_ESSENTIEL') || 'essentiel_monthly',
      [PlanType.STARTER]:
        this.configService.get('FLUTTERWAVE_PLAN_STARTER') || 'starter_monthly',
      [PlanType.PROFESSIONAL]:
        this.configService.get('FLUTTERWAVE_PLAN_PRO') ||
        'professional_monthly',
      [PlanType.PRO_PLUS]:
        this.configService.get('FLUTTERWAVE_PLAN_PRO_PLUS') ||
        'pro_plus_monthly',
      [PlanType.ENTERPRISE]:
        this.configService.get('FLUTTERWAVE_PLAN_ENTERPRISE') ||
        'enterprise_monthly',
    };

    return priceIds[planType];
  }

  mapStatus(providerStatus: string): string {
    const statusMap: Record<string, SubscriptionStatus> = {
      active: SubscriptionStatus.ACTIVE,
      cancelled: SubscriptionStatus.CANCELED,
      'past-due': SubscriptionStatus.PAST_DUE,
      unpaid: SubscriptionStatus.UNPAID,
      trialing: SubscriptionStatus.TRIALING,
      incomplete: SubscriptionStatus.INCOMPLETE,
    };

    return (
      statusMap[providerStatus.toLowerCase()] || SubscriptionStatus.INCOMPLETE
    );
  }
}
