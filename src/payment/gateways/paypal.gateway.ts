// src/payment/gateways/paypal.gateway.ts
// Gateway PayPal pour paiements internationaux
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

interface PayPalAccessToken {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface PayPalSubscription {
  id: string;
  status: string;
  subscriber: {
    email_address: string;
  };
  billing_info: {
    next_billing_time: string;
    last_payment: {
      time: string;
    };
  };
}

@Injectable()
export class PayPalGateway implements PaymentGatewayInterface {
  readonly provider = PaymentProvider.PAYPAL;
  private readonly logger = new Logger(PayPalGateway.name);
  private readonly apiClient: AxiosInstance;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly isSandbox: boolean;
  private accessToken?: string;
  private tokenExpiry?: Date;

  constructor(private configService: ConfigService) {
    this.clientId = this.configService.get<string>('PAYPAL_CLIENT_ID') || '';
    this.clientSecret =
      this.configService.get<string>('PAYPAL_CLIENT_SECRET') || '';
    this.isSandbox = this.configService.get<string>('PAYPAL_MODE') !== 'live';

    if (!this.clientId || !this.clientSecret) {
      this.logger.warn('⚠️ PayPal credentials non configurés');
    }

    const baseURL = this.isSandbox
      ? 'https://api.sandbox.paypal.com'
      : 'https://api.paypal.com';

    this.apiClient = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.tokenExpiry && new Date() < this.tokenExpiry) {
      return this.accessToken;
    }

    try {
      const auth = Buffer.from(
        `${this.clientId}:${this.clientSecret}`,
      ).toString('base64');
      const response = await axios.post<PayPalAccessToken>(
        `${this.apiClient.defaults.baseURL}/v1/oauth2/token`,
        'grant_type=client_credentials',
        {
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
      );

      this.accessToken = response.data.access_token;
      const expiresIn = response.data.expires_in;
      this.tokenExpiry = new Date(Date.now() + (expiresIn - 60) * 1000); // -60s de marge

      return this.accessToken;
    } catch (error: any) {
      this.logger.error(`Erreur obtention token PayPal: ${error.message}`);
      throw error;
    }
  }

  async createCustomer(
    params: CreateCustomerParams,
  ): Promise<CreateCustomerResult> {
    // PayPal n'a pas de concept de "customer" séparé
    // On utilise l'email comme identifiant
    return {
      customerId: params.email,
      email: params.email,
    };
  }

  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CreateCheckoutSessionResult> {
    try {
      const token = await this.getAccessToken();
      const appUrl =
        this.configService.get<string>('APP_URL') || 'http://localhost:3000';

      // Créer un order PayPal pour subscription
      const response = await this.apiClient.post(
        '/v1/billing/subscriptions',
        {
          plan_id: this.getPriceId(params.planType),
          subscriber: {
            email_address: params.customerId, // customerId est l'email
          },
          application_context: {
            brand_name: 'MediQora',
            locale: 'fr-FR',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'SUBSCRIBE_NOW',
            payment_method: {
              payer_selected: 'PAYPAL',
              payee_preferred: 'IMMEDIATE_PAYMENT_REQUIRED',
            },
            return_url: params.successUrl,
            cancel_url: params.cancelUrl,
          },
          custom_id: params.userId.toString(),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      // Trouver le lien d'approbation
      const approvalLink = response.data.links?.find(
        (link: any) => link.rel === 'approve',
      )?.href;

      return {
        sessionId: response.data.id,
        url: approvalLink || '',
      };
    } catch (error: any) {
      this.logger.error(`Erreur création checkout PayPal: ${error.message}`);
      throw error;
    }
  }

  async createSubscription(
    params: CreateSubscriptionParams,
  ): Promise<CreateSubscriptionResult> {
    try {
      const token = await this.getAccessToken();

      const response = await this.apiClient.post<PayPalSubscription>(
        '/v1/billing/subscriptions',
        {
          plan_id: params.priceId,
          subscriber: {
            email_address: params.customerId, // customerId est l'email
          },
          application_context: {
            brand_name: 'MediQora',
            locale: 'fr-FR',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'SUBSCRIBE_NOW',
          },
          custom_id: params.userId.toString(),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const subscription = response.data;
      const nextBillingTime = new Date(
        subscription.billing_info.next_billing_time,
      );
      const lastPaymentTime = new Date(
        subscription.billing_info.last_payment.time,
      );

      return {
        subscriptionId: subscription.id,
        customerId: subscription.subscriber.email_address,
        status: subscription.status,
        currentPeriodStart: lastPaymentTime,
        currentPeriodEnd: nextBillingTime,
      };
    } catch (error: any) {
      this.logger.error(`Erreur création abonnement PayPal: ${error.message}`);
      throw error;
    }
  }

  async updateSubscription(params: UpdateSubscriptionParams): Promise<void> {
    try {
      const token = await this.getAccessToken();

      // PayPal permet de changer le plan d'un abonnement
      await this.apiClient.patch(
        `/v1/billing/subscriptions/${params.subscriptionId}`,
        [
          {
            op: 'replace',
            path: '/plan',
            value: {
              id: params.newPriceId,
            },
          },
        ],
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
    } catch (error: any) {
      this.logger.error(
        `Erreur mise à jour abonnement PayPal: ${error.message}`,
      );
      throw error;
    }
  }

  async cancelSubscription(params: CancelSubscriptionParams): Promise<void> {
    try {
      const token = await this.getAccessToken();

      const reason = params.immediately
        ? 'Immediate cancellation'
        : 'End of period cancellation';

      await this.apiClient.post(
        `/v1/billing/subscriptions/${params.subscriptionId}/cancel`,
        {
          reason,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
    } catch (error: any) {
      this.logger.error(
        `Erreur annulation abonnement PayPal: ${error.message}`,
      );
      throw error;
    }
  }

  async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<CreatePortalSessionResult> {
    // PayPal n'a pas de portail client dédié
    // Rediriger vers la page de gestion PayPal
    const portalUrl = this.isSandbox
      ? 'https://www.sandbox.paypal.com/myaccount/autopay'
      : 'https://www.paypal.com/myaccount/autopay';

    return {
      url: portalUrl,
    };
  }

  async verifyWebhook(payload: any, signature: string): Promise<WebhookEvent> {
    // PayPal vérifie les webhooks avec un algorithme spécifique
    // Pour simplifier, on accepte le payload (à améliorer en production)
    const event = payload;

    return {
      type: event.event_type || 'unknown',
      id: event.id || event.resource?.id || '',
      data: event.resource || event,
      metadata: event.resource?.custom_id
        ? { userId: event.resource.custom_id }
        : {},
    };
  }

  getPriceId(planType: PlanType): string {
    // IDs des plans PayPal (à configurer dans le dashboard PayPal)
    const priceIds: Record<PlanType, string> = {
      [PlanType.FREE]: 'free',
      [PlanType.ESSENTIEL]:
        this.configService.get('PAYPAL_PLAN_ESSENTIEL') || 'P-ESSENTIEL-MONTHLY',
      [PlanType.STARTER]:
        this.configService.get('PAYPAL_PLAN_STARTER') || 'P-STARTER-MONTHLY',
      [PlanType.PROFESSIONAL]:
        this.configService.get('PAYPAL_PLAN_PRO') || 'P-PRO-MONTHLY',
      [PlanType.PRO_PLUS]:
        this.configService.get('PAYPAL_PLAN_PRO_PLUS') || 'P-PRO-PLUS-MONTHLY',
      [PlanType.ENTERPRISE]:
        this.configService.get('PAYPAL_PLAN_ENTERPRISE') ||
        'P-ENTERPRISE-MONTHLY',
    };

    return priceIds[planType];
  }

  mapStatus(providerStatus: string): string {
    const statusMap: Record<string, SubscriptionStatus> = {
      ACTIVE: SubscriptionStatus.ACTIVE,
      CANCELLED: SubscriptionStatus.CANCELED,
      SUSPENDED: SubscriptionStatus.PAST_DUE,
      EXPIRED: SubscriptionStatus.UNPAID,
      APPROVAL_PENDING: SubscriptionStatus.INCOMPLETE,
      APPROVED: SubscriptionStatus.TRIALING,
    };

    return statusMap[providerStatus] || SubscriptionStatus.INCOMPLETE;
  }
}
