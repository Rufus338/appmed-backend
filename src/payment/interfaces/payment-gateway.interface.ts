// src/payment/interfaces/payment-gateway.interface.ts
// Interface commune pour toutes les passerelles de paiement
import { PlanType } from '../../subscription/subscription.entity';

export enum PaymentProvider {
  STRIPE = 'stripe',
  FLUTTERWAVE = 'flutterwave',
  PAYPAL = 'paypal',
}

export interface CreateCustomerParams {
  email: string;
  name?: string;
  phone?: string;
  metadata?: Record<string, string>;
}

export interface CreateCustomerResult {
  customerId: string;
  email?: string;
}

export interface CreateCheckoutSessionParams {
  customerId: string;
  planType: PlanType;
  amount: number; // en centimes
  currency: string;
  userId: number;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface CreateCheckoutSessionResult {
  sessionId: string;
  url: string;
  clientSecret?: string; // Pour Stripe Elements
}

export interface CreateSubscriptionParams {
  customerId: string;
  planType: PlanType;
  priceId: string;
  userId: number;
  trialDays?: number;
}

export interface CreateSubscriptionResult {
  subscriptionId: string;
  customerId: string;
  status: string;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  clientSecret?: string; // Pour Stripe Elements
}

export interface UpdateSubscriptionParams {
  subscriptionId: string;
  newPriceId: string;
}

export interface CancelSubscriptionParams {
  subscriptionId: string;
  immediately?: boolean;
}

export interface CreatePortalSessionParams {
  customerId: string;
  returnUrl: string;
}

export interface CreatePortalSessionResult {
  url: string;
}

export interface WebhookEvent {
  type: string;
  id: string;
  data: any;
  metadata?: Record<string, string>;
}

/**
 * Interface commune pour toutes les passerelles de paiement
 */
export interface PaymentGatewayInterface {
  /**
   * Nom du provider (stripe, flutterwave, paypal)
   */
  readonly provider: PaymentProvider;

  /**
   * Créer ou récupérer un client
   */
  createCustomer(params: CreateCustomerParams): Promise<CreateCustomerResult>;

  /**
   * Créer une session de checkout pour paiement unique
   */
  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CreateCheckoutSessionResult>;

  /**
   * Créer un abonnement récurrent
   */
  createSubscription(params: CreateSubscriptionParams): Promise<CreateSubscriptionResult>;

  /**
   * Mettre à jour un abonnement (changement de plan)
   */
  updateSubscription(params: UpdateSubscriptionParams): Promise<void>;

  /**
   * Annuler un abonnement
   */
  cancelSubscription(params: CancelSubscriptionParams): Promise<void>;

  /**
   * Créer une session pour le portail client
   */
  createPortalSession(params: CreatePortalSessionParams): Promise<CreatePortalSessionResult>;

  /**
   * Vérifier et parser un webhook
   */
  verifyWebhook(payload: any, signature: string): Promise<WebhookEvent>;

  /**
   * Obtenir l'ID du prix pour un plan
   */
  getPriceId(planType: PlanType): string;

  /**
   * Mapper le statut du provider vers notre enum
   */
  mapStatus(providerStatus: string): string;
}

