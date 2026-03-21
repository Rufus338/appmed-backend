import { createHmac } from 'crypto';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { WebhookDeliveryService } from './webhook-delivery.service';

describe('WebhookDeliveryService', () => {
  const deliveryRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(async (data) => data),
    createQueryBuilder: jest.fn(),
  } as any;

  const webhookRepo = {
    findOne: jest.fn(),
  } as any;

  let service: WebhookDeliveryService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new WebhookDeliveryService(deliveryRepo, webhookRepo);
  });

  it('verifySignatureHeader doit valider une signature correcte', () => {
    const secret = 'whsec_test_secret';
    const payload = { patientId: 'sandbox-1', event: 'patient.created' };
    const timestamp = Math.floor(Date.now() / 1000);
    const signedPayload = `${timestamp}.${JSON.stringify(payload)}`;
    const digest = createHmac('sha256', secret)
      .update(signedPayload)
      .digest('hex');
    const signatureHeader = `t=${timestamp},v1=${digest}`;

    const valid = service.verifySignatureHeader({
      signingSecret: secret,
      payload,
      signatureHeader,
    });

    expect(valid).toBe(true);
  });

  it('verifySignatureHeader doit rejeter une signature invalide', () => {
    const valid = service.verifySignatureHeader({
      signingSecret: 'whsec_test_secret',
      payload: { a: 1 },
      signatureHeader: 't=123,v1=invalid',
      toleranceSeconds: 999999,
    });

    expect(valid).toBe(false);
  });

  it('replayDeadDelivery doit repasser en pending et relancer la livraison', async () => {
    deliveryRepo.findOne.mockResolvedValue({
      id: 'delivery-1',
      status: 'dead',
      deadLetterReason: 'HTTP 500',
    });

    const deliverOnceSpy = jest
      .spyOn(service, 'deliverOnce')
      .mockResolvedValue({ id: 'delivery-1', status: 'success' } as any);

    const result = await service.replayDeadDelivery('delivery-1');

    expect(deliveryRepo.save).toHaveBeenCalled();
    expect(deliverOnceSpy).toHaveBeenCalledWith('delivery-1');
    expect(result.status).toBe('success');
  });
});
