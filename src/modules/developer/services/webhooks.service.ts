import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, randomBytes } from 'crypto';
import { Webhook } from '../entities/webhook.entity';
import { WebhookDelivery } from '../entities/webhook-delivery.entity';
import { DeveloperAuditService } from './developer-audit.service';

@Injectable()
export class WebhooksService {
  constructor(
    @InjectRepository(Webhook)
    private readonly webhookRepo: Repository<Webhook>,
    @InjectRepository(WebhookDelivery)
    private readonly deliveryRepo: Repository<WebhookDelivery>,
    private readonly auditService: DeveloperAuditService,
  ) {}

  private hashSecret(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }

  async createWebhook(input: {
    name: string;
    url: string;
    subscribedEvents: string[];
    maxRetries?: number;
    timeoutMs?: number;
    createdBy?: string;
  }) {
    const signingSecret = `whsec_${randomBytes(24).toString('hex')}`;
    const row = this.webhookRepo.create({
      name: input.name,
      url: input.url,
      subscribedEvents: input.subscribedEvents,
      signingSecret,
      secretHash: this.hashSecret(signingSecret),
      secretPreview: `${signingSecret.slice(0, 10)}...${signingSecret.slice(-4)}`,
      maxRetries: input.maxRetries ?? 8,
      timeoutMs: input.timeoutMs ?? 10000,
      createdBy: input.createdBy,
    });

    const saved = await this.webhookRepo.save(row);
    await this.auditService.log({
      actorId: input.createdBy,
      action: 'developer.webhook.created',
      targetType: 'Webhook',
      targetId: saved.id,
      metadata: { subscribedEvents: saved.subscribedEvents },
    });

    return {
      ...saved,
      signingSecret,
    };
  }

  async listWebhooks(): Promise<Webhook[]> {
    const rows = await this.webhookRepo.find({ order: { createdAt: 'DESC' } });
    return rows.map((row) => {
      row.signingSecret = '***HIDDEN***';
      return row;
    });
  }

  async getWebhookById(id: string): Promise<Webhook | null> {
    return this.webhookRepo.findOne({ where: { id } });
  }

  async updateWebhook(id: string, input: Partial<Webhook>): Promise<Webhook> {
    const current = await this.webhookRepo.findOne({ where: { id } });
    if (!current) throw new NotFoundException('Webhook not found');

    Object.assign(current, input);
    return this.webhookRepo.save(current);
  }

  async deleteWebhook(id: string): Promise<void> {
    const current = await this.webhookRepo.findOne({ where: { id } });
    if (!current) throw new NotFoundException('Webhook not found');
    await this.webhookRepo.remove(current);
  }

  async getDeliveries(
    webhookId: string,
    limit = 100,
  ): Promise<WebhookDelivery[]> {
    return this.deliveryRepo.find({
      where: { webhookId },
      order: { createdAt: 'DESC' },
      take: Math.min(limit, 500),
    });
  }

  async createDeliveriesForEvent(
    eventName: string,
    payload: Record<string, any>,
  ) {
    const hooks = await this.webhookRepo
      .createQueryBuilder('hook')
      .where('hook.isActive = true')
      .andWhere(':eventName = ANY(hook.subscribedEvents)', { eventName })
      .getMany();

    if (!hooks.length) {
      return { queued: 0 };
    }

    const created = hooks.map((hook) =>
      this.deliveryRepo.create({
        webhookId: hook.id,
        eventName,
        payload,
        maxRetries: hook.maxRetries,
      }),
    );

    await this.deliveryRepo.save(created);
    return { queued: created.length };
  }
}
