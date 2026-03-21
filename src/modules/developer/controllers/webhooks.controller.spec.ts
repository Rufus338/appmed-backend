import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from '../services/webhooks.service';
import { WebhookDeliveryService } from '../services/webhook-delivery.service';

describe('WebhooksController', () => {
  let controller: WebhooksController;
  let webhooksService: any;
  let webhookDeliveryService: any;

  beforeEach(() => {
    webhooksService = {
      createDeliveriesForEvent: jest.fn(),
      getWebhookById: jest.fn(),
      listWebhooks: jest.fn(),
    };

    webhookDeliveryService = {
      getDeadLetterQueue: jest.fn(),
      replayDeadDelivery: jest.fn(),
      verifySignatureHeader: jest.fn(),
    };

    controller = new WebhooksController(
      webhooksService as WebhooksService,
      webhookDeliveryService as WebhookDeliveryService,
    );
  });

  it('simulateSandboxEvent doit mettre un event en file', async () => {
    webhooksService.createDeliveriesForEvent.mockResolvedValue({ queued: 1 });

    const result = await controller.simulateSandboxEvent({
      eventName: 'patient.created',
      payload: { patientId: 'sandbox-1' },
    });

    expect(webhooksService.createDeliveriesForEvent).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ queued: 1 });
  });

  it('getDeadLetterQueue doit déléguer au service de delivery', async () => {
    webhookDeliveryService.getDeadLetterQueue.mockResolvedValue([
      { id: 'dlq-1' },
    ]);

    const result = await controller.getDeadLetterQueue('50');

    expect(webhookDeliveryService.getDeadLetterQueue).toHaveBeenCalledWith(50);
    expect(result).toEqual([{ id: 'dlq-1' }]);
  });

  it('replayDelivery doit relancer une delivery dead', async () => {
    webhookDeliveryService.replayDeadDelivery.mockResolvedValue({
      id: 'delivery-1',
      status: 'success',
    });

    const result = await controller.replayDelivery('delivery-1');

    expect(webhookDeliveryService.replayDeadDelivery).toHaveBeenCalledWith(
      'delivery-1',
    );
    expect(result.status).toBe('success');
  });

  it('verifySignature retourne valid=false si webhook introuvable', async () => {
    webhooksService.getWebhookById.mockResolvedValue(null);

    const result = await controller.verifySignature({
      webhookId: 'missing',
      payload: { hello: 'world' },
      signatureHeader: 't=1,v1=x',
    });

    expect(result.valid).toBe(false);
  });

  it('verifySignature retourne valid selon le service', async () => {
    webhooksService.getWebhookById.mockResolvedValue({
      id: 'wh_1',
      signingSecret: 'whsec_123',
    });
    webhookDeliveryService.verifySignatureHeader.mockReturnValue(true);

    const result = await controller.verifySignature({
      webhookId: 'wh_1',
      payload: { event: 'patient.created' },
      signatureHeader: 't=123,v1=abc',
    });

    expect(webhookDeliveryService.verifySignatureHeader).toHaveBeenCalledTimes(
      1,
    );
    expect(result).toEqual({ valid: true });
  });
});
