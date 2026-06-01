// src/subscription/services/payment-webhook.service.ts
// Service pour gérer les webhooks de paiement Stripe

import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription, SubscriptionStatus } from '../subscription.entity';
import { QuotaExtension } from '../quota-extension.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';
import { TrackingService } from '../tracking.service';
import crypto from 'crypto';

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: any;
  };
  created: number;
}

interface StripePaymentMetadata {
  userId?: string;
  planType?: string;
  extensionType?: 'ia_quota'; // Extension types
}

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);
  private readonly webhookSecret: string;

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(QuotaExtension)
    private readonly extensionRepo: Repository<QuotaExtension>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    private readonly trackingService: TrackingService,
    private readonly configService: ConfigService,
  ) {
    this.webhookSecret =
      this.configService.get<string>('STRIPE_WEBHOOK_SECRET') || '';
  }

  /**
   * Vérifier la signature du webhook Stripe
   */
  verifyWebhookSignature(body: string, signature: string): boolean {
    if (!this.webhookSecret) {
      this.logger.warn('⚠️ STRIPE_WEBHOOK_SECRET non configurée');
      return false;
    }

    try {
      const hash = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(body)
        .digest('hex');

      const expectedSignature = `t=${Math.floor(Date.now() / 1000)},v1=${hash}`;

      // Stripe signature format: t=timestamp,v1=hash
      const [, version, receivedHash] =
        signature.match(/t=(\d+),v1=([a-f0-9]+)/) || [];

      return receivedHash === hash;
    } catch (error) {
      this.logger.error('Erreur lors de la vérification de la signature:', error);
      return false;
    }
  }

  /**
   * Traiter un événement webhook Stripe
   */
  async processWebhookEvent(event: StripeEvent): Promise<void> {
    this.logger.log(`📩 Événement Stripe reçu: ${event.type}`);

    try {
      switch (event.type) {
        case 'charge.succeeded':
          await this.handleChargeSucceeded(event.data.object);
          break;

        case 'charge.failed':
          await this.handleChargeFailed(event.data.object);
          break;

        case 'customer.subscription.created':
          await this.handleSubscriptionCreated(event.data.object);
          break;

        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object);
          break;

        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object);
          break;

        case 'invoice.paid':
          await this.handleInvoicePaid(event.data.object);
          break;

        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(event.data.object);
          break;

        default:
          this.logger.log(
            `⏭️ Événement ${event.type} non géré, ignoré`,
          );
      }
    } catch (error) {
      this.logger.error(
        `Erreur lors du traitement de l'événement ${event.type}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Gérer un paiement réussi (charge.succeeded)
   */
  private async handleChargeSucceeded(charge: any): Promise<void> {
    this.logger.log(`✅ Paiement réussi: ${charge.id}`);

    const metadata: StripePaymentMetadata = charge.metadata || {};
    const userId = metadata.userId ? parseInt(metadata.userId, 10) : null;

    if (!userId) {
      this.logger.warn('Métadonnée userId manquante dans le paiement');
      return;
    }

    // Vérifier si c'est pour une extension IA
    if (metadata.extensionType === 'ia_quota') {
      await this.activateIaQuotaExtension(userId, charge);
    } else if (metadata.planType) {
      // Sinon, c'est pour un changement de plan
      await this.activatePlan(userId, metadata.planType, charge);
    }

    // Tracker l'événement
    await this.trackingService.recordPaymentSucceeded(userId, charge.id, charge.amount);
  }

  /**
   * Gérer un paiement échoué (charge.failed)
   */
  private async handleChargeFailed(charge: any): Promise<void> {
    this.logger.warn(`❌ Paiement échoué: ${charge.id} - ${charge.failure_message}`);

    const metadata: StripePaymentMetadata = charge.metadata || {};
    const userId = metadata.userId ? parseInt(metadata.userId, 10) : null;

    if (userId) {
      await this.trackingService.recordPaymentFailed(
        userId,
        charge.id,
        charge.failure_message,
      );
    }
  }

  /**
   * Gérer la création d'un abonnement Stripe
   */
  private async handleSubscriptionCreated(subscription: any): Promise<void> {
    this.logger.log(`✅ Abonnement créé: ${subscription.id}`);

    const metadata: StripePaymentMetadata = subscription.metadata || {};
    const userId = metadata.userId ? parseInt(metadata.userId, 10) : null;

    if (!userId) {
      this.logger.warn(
        'Métadonnée userId manquante dans la création d\'abonnement',
      );
      return;
    }

    // Mettre à jour l'abonnement dans la DB
    const userSubscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (userSubscription) {
      userSubscription.stripeSubscriptionId = subscription.id;
      userSubscription.stripeCustomerId = subscription.customer;
      await this.subscriptionRepo.save(userSubscription);

      this.logger.log(
        `✅ Abonnement Stripe lié: user=${userId}, stripe_id=${subscription.id}`,
      );
    }
  }

  /**
   * Gérer la mise à jour d'un abonnement Stripe
   */
  private async handleSubscriptionUpdated(subscription: any): Promise<void> {
    this.logger.log(`📝 Abonnement mis à jour: ${subscription.id}`);

    const userSubscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: subscription.id },
    });

    if (!userSubscription) {
      this.logger.warn(`Abonnement Stripe ${subscription.id} non trouvé en DB`);
      return;
    }

    // Mettre à jour le statut
    const newStatus =
      subscription.status === 'active' ? SubscriptionStatus.ACTIVE : SubscriptionStatus.ACTIVE;
    userSubscription.status = newStatus;

    await this.subscriptionRepo.save(userSubscription);
    this.logger.log(
      `✅ Abonnement mis à jour: status=${newStatus}`,
    );
  }

  /**
   * Gérer la suppression d'un abonnement Stripe
   */
  private async handleSubscriptionDeleted(subscription: any): Promise<void> {
    this.logger.log(`🗑️ Abonnement supprimé: ${subscription.id}`);

    const userSubscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: subscription.id },
    });

    if (!userSubscription) {
      this.logger.warn(`Abonnement Stripe ${subscription.id} non trouvé en DB`);
      return;
    }

    // Marquer comme cancelled
    userSubscription.status = SubscriptionStatus.CANCELED;
    userSubscription.canceledAt = new Date();

    await this.subscriptionRepo.save(userSubscription);
    this.logger.log(`✅ Abonnement marqué comme annulé`);
  }

  /**
   * Gérer un paiement de facture réussi (invoice.paid)
   */
  private async handleInvoicePaid(invoice: any): Promise<void> {
    this.logger.log(`💰 Facture payée: ${invoice.id}`);

    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: invoice.subscription },
    });

    if (!subscription) {
      this.logger.warn(`Abonnement ${invoice.subscription} non trouvé`);
      return;
    }

    // Renouveler la période de facturation
    subscription.currentPeriodStart = new Date(
      invoice.period_start * 1000,
    );
    subscription.currentPeriodEnd = new Date(invoice.period_end * 1000);
    subscription.status = SubscriptionStatus.ACTIVE;

    await this.subscriptionRepo.save(subscription);

    this.logger.log(
      `✅ Période de facturation renouvelée pour user=${subscription.userId}`,
    );
  }

  /**
   * Gérer un échec de paiement de facture (invoice.payment_failed)
   */
  private async handleInvoicePaymentFailed(invoice: any): Promise<void> {
    this.logger.warn(`⚠️ Paiement de facture échoué: ${invoice.id}`);

    const subscription = await this.subscriptionRepo.findOne({
      where: { stripeSubscriptionId: invoice.subscription },
    });

    if (!subscription) {
      return;
    }

    await this.trackingService.recordInvoicePaymentFailed(
      subscription.userId,
      invoice.id,
    );
  }

  /**
   * Activer une extension IA après paiement
   */
  private async activateIaQuotaExtension(
    userId: number,
    charge: any,
  ): Promise<void> {
    this.logger.log(
      `🚀 Activation extension IA: user=${userId}, charge=${charge.id}`,
    );

    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      this.logger.warn(`Abonnement non trouvé pour user ${userId}`);
      return;
    }

    // Ne pas créer d'extensions pour les plans Entreprise
    // Check if the plan is enterprise (need to load plan relation if not already loaded)
    const plan = subscription.plan || (subscription.planId 
      ? await this.planRepository.findOne({ where: { id: subscription.planId } }) 
      : null);
    
    if (plan?.isEnterprise) {
      this.logger.log('Plans Entreprise: extensions non autorisées');
      return;
    }

    // Créer l'extension
    // Prix standard: 5$ = 100 requêtes
    const requestsIncluded = 100;

    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 1);
    expiresAt.setDate(0); // Dernier jour du mois

    const extension = this.extensionRepo.create({
      userId,
      requestsTotal: requestsIncluded,
      requestsUsed: 0,
      pricePaid: charge.amount / 100, // Convertir cents en USD
      expiresAt,
      isActive: true,
    });

    await this.extensionRepo.save(extension);

    this.logger.log(
      `✅ Extension IA activée: ${requestsIncluded} requêtes, expires=${expiresAt.toISOString()}`,
    );
  }

  /**
   * Activer un plan après paiement
   */
  private async activatePlan(
    userId: number,
    planType: string,
    charge: any,
  ): Promise<void> {
    this.logger.log(
      `🚀 Activation plan: user=${userId}, plan=${planType}, charge=${charge.id}`,
    );

    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      this.logger.warn(`Abonnement non trouvé pour user ${userId}`);
      return;
    }

    // Mettre à jour le plan
    subscription.planType = planType as any;
    subscription.status = SubscriptionStatus.ACTIVE;
    // Note: stripeChargeId is not available on Subscription entity
    // subscription.stripeChargeId = charge.id;

    // Définir la période de facturation (1 mois)
    subscription.currentPeriodStart = new Date();
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 1);
    subscription.currentPeriodEnd = endDate;

    await this.subscriptionRepo.save(subscription);

    this.logger.log(
      `✅ Plan activé: ${planType} jusqu'au ${endDate.toISOString()}`,
    );
  }
}
