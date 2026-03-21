import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { WebhooksService } from '../services/webhooks.service';
import { WebhookDeliveryService } from '../services/webhook-delivery.service';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';
import { UpdateWebhookDto } from '../dto/update-webhook.dto';

@ApiTags('Developer Webhooks')
@Controller('developer/webhooks')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly webhookDeliveryService: WebhookDeliveryService,
  ) {}

  @Get()
  listWebhooks() {
    return this.webhooksService.listWebhooks();
  }

  @Post()
  createWebhook(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      url: string;
      subscribedEvents: string[];
      maxRetries?: number;
      timeoutMs?: number;
    },
  ) {
    return this.webhooksService.createWebhook({
      ...body,
      createdBy: req?.user?.membership?.id,
    });
  }

  @Patch(':id')
  updateWebhook(@Param('id') id: string, @Body() body: UpdateWebhookDto) {
    return this.webhooksService.updateWebhook(id, body);
  }

  @Delete(':id')
  async deleteWebhook(@Param('id') id: string) {
    await this.webhooksService.deleteWebhook(id);
    return { success: true };
  }

  @Get(':id/deliveries')
  getDeliveries(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.webhooksService.getDeliveries(id, Number(limit || 100));
  }

  @Post('deliveries/process')
  processPending(@Query('limit') limit?: string) {
    return this.webhookDeliveryService.processPending(Number(limit || 50));
  }

  @Post('deliveries/:id/retry')
  retryDelivery(@Param('id') id: string) {
    return this.webhookDeliveryService.deliverOnce(id);
  }

  @Get('deliveries/dead-letter')
  getDeadLetterQueue(@Query('limit') limit?: string) {
    return this.webhookDeliveryService.getDeadLetterQueue(Number(limit || 100));
  }

  @Post('deliveries/:id/replay')
  replayDelivery(@Param('id') id: string) {
    return this.webhookDeliveryService.replayDeadDelivery(id);
  }

  @Post('verify-signature')
  async verifySignature(
    @Body()
    body: {
      webhookId: string;
      payload: Record<string, any>;
      signatureHeader: string;
      toleranceSeconds?: number;
    },
  ) {
    const webhook = await this.webhooksService.getWebhookById(body.webhookId);

    if (!webhook) {
      return { valid: false, reason: 'Webhook not found' };
    }

    const valid = this.webhookDeliveryService.verifySignatureHeader({
      signingSecret: webhook.signingSecret,
      payload: body.payload,
      signatureHeader: body.signatureHeader,
      toleranceSeconds: body.toleranceSeconds,
    });

    return { valid };
  }

  @Post('sandbox/simulate')
  simulateSandboxEvent(
    @Body() body: { eventName: string; payload?: Record<string, any> },
  ) {
    return this.webhooksService.createDeliveriesForEvent(body.eventName, {
      event: body.eventName,
      environment: 'sandbox',
      createdAt: new Date().toISOString(),
      data: body.payload || {
        patientId: 'sandbox-patient-001',
        firstName: 'Demo',
        lastName: 'Patient',
      },
    });
  }
}
