// src/subscription/controllers/payment-webhook.controller.ts
// Contrôleur pour recevoir les webhooks de paiement Stripe

import {
  Controller,
  Post,
  Body,
  Headers,
  Logger,
  RawBodyRequest,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaymentWebhookService } from '../services/payment-webhook.service';

@ApiTags('Subscription - Webhooks')
@Controller('webhooks/payment')
export class PaymentWebhookController {
  private readonly logger = new Logger(PaymentWebhookController.name);

  constructor(
    private readonly paymentWebhookService: PaymentWebhookService,
  ) {}

  /**
   * Endpoint public pour recevoir les webhooks Stripe
   * POST /webhooks/payment/stripe
   */
  @Post('stripe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook Stripe pour les paiements',
    description:
      'Endpoint pour recevoir les événements de paiement depuis Stripe. Ne pas authentifier.',
  })
  async handleStripeWebhook(
    @Req() req: RawBodyRequest<any>,
    @Headers('stripe-signature') signature: string,
  ): Promise<{ received: boolean; status: string }> {
    const rawBody = req.rawBody || req.body;

    // Vérifier la signature
    const isValid =
      this.paymentWebhookService.verifyWebhookSignature(
        typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody),
        signature,
      );

    if (!isValid) {
      this.logger.warn(
        '⚠️ Webhook reçu avec signature invalide, ignoré',
      );
      // Retourner 200 quand même pour ne pas que Stripe réessaie
      return { received: false, status: 'signature_invalid' };
    }

    try {
      const event = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;

      // Traiter l'événement
      await this.paymentWebhookService.processWebhookEvent(event);

      this.logger.log(`✅ Webhook ${event.type} traité avec succès`);

      return { received: true, status: 'processed' };
    } catch (error) {
      this.logger.error('Erreur lors du traitement du webhook:', error);
      // Retourner 200 pour éviter que Stripe réessaie
      return { received: true, status: 'error_processed' };
    }
  }

  /**
   * Endpoint de test pour vérifier que le webhook fonctionne
   * GET /webhooks/payment/health
   */
  @Post('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Test de santé du webhook',
    description: 'Endpoint pour vérifier que le service webhook est actif',
  })
  async healthCheck(): Promise<{ status: string; timestamp: string }> {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
