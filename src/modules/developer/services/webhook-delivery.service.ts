import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import {
  WebhookDelivery,
  WebhookDeliveryStatus,
} from '../entities/webhook-delivery.entity';
import { Webhook } from '../entities/webhook.entity';
import { PrometheusMetricsService } from '../../../observability/prometheus-metrics.service';

@Injectable()
export class WebhookDeliveryService {
  private readonly logger = new Logger(WebhookDeliveryService.name);

  constructor(
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    @InjectRepository(Webhook)
    private readonly webhookRepo: Repository<Webhook>,
    @Optional()
    private readonly prometheusMetrics?: PrometheusMetricsService,
  ) {}

  private buildSignature(
    secret: string,
    payload: Record<string, any>,
    timestamp: number,
  ) {
    const body = JSON.stringify(payload);
    const signedPayload = `${timestamp}.${body}`;
    const digest = createHmac('sha256', secret)
      .update(signedPayload)
      .digest('hex');
    return `t=${timestamp},v1=${digest}`;
  }

  private computeNextRetryDate(attemptCount: number): Date {
    const baseSeconds = 30;
    const backoffSeconds = Math.min(baseSeconds * 2 ** attemptCount, 3600);
    return new Date(Date.now() + backoffSeconds * 1000);
  }

  private safeEquals(a: string, b: string): boolean {
    const aBuffer = Buffer.from(a, 'utf8');
    const bBuffer = Buffer.from(b, 'utf8');
    if (aBuffer.length !== bBuffer.length) return false;
    return timingSafeEqual(aBuffer, bBuffer);
  }

  verifySignatureHeader(input: {
    signingSecret: string;
    payload: Record<string, any>;
    signatureHeader: string;
    toleranceSeconds?: number;
  }): boolean {
    const tolerance = input.toleranceSeconds ?? 300;
    const signature = input.signatureHeader || '';

    const parts = signature
      .split(',')
      .reduce<Record<string, string>>((acc, part) => {
        const [key, value] = part.split('=');
        if (key && value) acc[key.trim()] = value.trim();
        return acc;
      }, {});

    if (!parts.t || !parts.v1) {
      return false;
    }

    const timestamp = Number(parts.t);
    if (!Number.isFinite(timestamp)) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > tolerance) {
      return false;
    }

    const expected = this.buildSignature(
      input.signingSecret,
      input.payload,
      timestamp,
    );
    const expectedDigest =
      expected
        .split(',')
        .find((p) => p.startsWith('v1='))
        ?.replace('v1=', '') || '';
    return this.safeEquals(expectedDigest, parts.v1);
  }

  async getDeadLetterQueue(limit = 100): Promise<WebhookDelivery[]> {
    return this.deliveryRepo.find({
      where: { status: WebhookDeliveryStatus.DEAD },
      order: { updatedAt: 'DESC' },
      take: Math.min(limit, 500),
    });
  }

  async replayDeadDelivery(deliveryId: string): Promise<WebhookDelivery> {
    const delivery = await this.deliveryRepo.findOne({
      where: { id: deliveryId },
    });
    if (!delivery) {
      throw new Error('Delivery not found');
    }

    delivery.status = WebhookDeliveryStatus.PENDING;
    delivery.nextRetryAt = new Date();
    delivery.deadLetterReason = undefined;
    await this.deliveryRepo.save(delivery);

    return this.deliverOnce(deliveryId);
  }

  async processPending(limit = 50): Promise<{ processed: number }> {
    const deliveries = await this.deliveryRepo
      .createQueryBuilder('delivery')
      .where('delivery.status = :status', {
        status: WebhookDeliveryStatus.PENDING,
      })
      .andWhere(
        '(delivery.nextRetryAt IS NULL OR delivery.nextRetryAt <= :now)',
        {
          now: new Date(),
        },
      )
      .orderBy('delivery.createdAt', 'ASC')
      .take(limit)
      .getMany();

    for (const delivery of deliveries) {
      await this.deliverOnce(delivery.id);
    }

    return { processed: deliveries.length };
  }

  async deliverOnce(deliveryId: string): Promise<WebhookDelivery> {
    const start = Date.now();
    const delivery = await this.deliveryRepo.findOne({
      where: { id: deliveryId },
    });
    if (!delivery) {
      throw new Error('Delivery not found');
    }

    const webhook = await this.webhookRepo.findOne({
      where: { id: delivery.webhookId },
    });
    if (!webhook) {
      delivery.status = WebhookDeliveryStatus.DEAD;
      delivery.deadLetterReason = 'Webhook deleted';
      this.prometheusMetrics?.recordDeveloperWebhookDelivery({
        eventName: delivery.eventName,
        status: 'dead',
        attempt: delivery.attemptCount,
        latencyMs: Date.now() - start,
        authSystem: 'api_key',
      });
      return this.deliveryRepo.save(delivery);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.buildSignature(
      webhook.signingSecret,
      delivery.payload,
      timestamp,
    );
    const traceId = delivery.traceId || randomUUID();

    delivery.attemptCount += 1;
    delivery.lastAttemptAt = new Date();
    delivery.traceId = traceId;
    delivery.signature = signature;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        webhook.timeoutMs || 10000,
      );

      const response = await fetch(webhook.url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Mediqora-Event': delivery.eventName,
          'X-Mediqora-Trace-Id': traceId,
          'X-Mediqora-Signature': signature,
        },
        body: JSON.stringify(delivery.payload),
      });

      clearTimeout(timeoutId);
      const responseText = await response.text();

      delivery.responseStatus = response.status;
      delivery.responseBody = responseText.slice(0, 5000);

      if (response.ok) {
        delivery.status = WebhookDeliveryStatus.SUCCESS;
        delivery.nextRetryAt = undefined;
      } else if (delivery.attemptCount >= delivery.maxRetries) {
        delivery.status = WebhookDeliveryStatus.DEAD;
        delivery.deadLetterReason = `HTTP ${response.status} after max retries`;
      } else {
        delivery.status = WebhookDeliveryStatus.PENDING;
        delivery.nextRetryAt = this.computeNextRetryDate(delivery.attemptCount);
      }

      this.prometheusMetrics?.recordDeveloperWebhookDelivery({
        eventName: delivery.eventName,
        status:
          delivery.status === WebhookDeliveryStatus.SUCCESS
            ? 'success'
            : delivery.status === WebhookDeliveryStatus.DEAD
              ? 'dead'
              : 'pending',
        attempt: delivery.attemptCount,
        latencyMs: Date.now() - start,
        authSystem: 'api_key',
      });
    } catch (error) {
      delivery.errorMessage =
        error instanceof Error ? error.message : 'Unknown delivery error';

      if (delivery.attemptCount >= delivery.maxRetries) {
        delivery.status = WebhookDeliveryStatus.DEAD;
        delivery.deadLetterReason = delivery.errorMessage;
      } else {
        delivery.status = WebhookDeliveryStatus.PENDING;
        delivery.nextRetryAt = this.computeNextRetryDate(delivery.attemptCount);
      }

      this.prometheusMetrics?.recordDeveloperWebhookDelivery({
        eventName: delivery.eventName,
        status:
          delivery.status === WebhookDeliveryStatus.DEAD ? 'dead' : 'failed',
        attempt: delivery.attemptCount,
        latencyMs: Date.now() - start,
        authSystem: 'api_key',
      });

      this.logger.warn(
        `Webhook delivery failed (${delivery.id}): ${delivery.errorMessage}`,
      );
    }

    return this.deliveryRepo.save(delivery);
  }
}
