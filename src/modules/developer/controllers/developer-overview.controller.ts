import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ApiKeysService } from '../services/api-keys.service';
import { WebhooksService } from '../services/webhooks.service';
import { UsageService } from '../services/usage.service';
import { EventsService } from '../services/events.service';
import { ApplicationsService } from '../services/applications.service';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer Platform')
@Controller('developer/overview')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class DeveloperOverviewController {
  constructor(
    private readonly apiKeysService: ApiKeysService,
    private readonly webhooksService: WebhooksService,
    private readonly usageService: UsageService,
    private readonly eventsService: EventsService,
    private readonly applicationsService: ApplicationsService,
  ) {}

  @Get()
  async getOverview() {
    const [apiKeys, webhooks, usage, events, applications] = await Promise.all([
      this.apiKeysService.listKeys(),
      this.webhooksService.listWebhooks(),
      this.usageService.getUsageDashboard(30),
      this.eventsService.listEvents(),
      this.applicationsService.listApplications(),
    ]);

    return {
      cards: {
        apiKeys: apiKeys.length,
        activeWebhooks: webhooks.filter((w) => w.isActive).length,
        applications: applications.filter((a) => a.isActive).length,
        registeredEvents: events.length,
        last30DaysRequests: usage.totalRequests,
        errorRate: usage.errorRate,
        avgLatency: usage.averageLatency,
      },
      health: {
        webhooksQueued: true,
        eventRegistrySeeded: events.length > 0,
      },
    };
  }

  @Get('sandbox/fake-patients')
  getSandboxFakePatients() {
    return {
      environment: 'sandbox',
      data: [
        {
          id: 'sandbox-patient-001',
          firstName: 'Demo',
          lastName: 'Patient',
          birthDate: '1990-01-01',
        },
        {
          id: 'sandbox-patient-002',
          firstName: 'Test',
          lastName: 'Workflow',
          birthDate: '1985-06-15',
        },
      ],
    };
  }
}
