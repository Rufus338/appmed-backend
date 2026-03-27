import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ObservabilityModule } from '../../observability/observability.module';
import { StaffModule } from '../../staff/staff.module';
import { SecurityModule } from '../../security/security.module';
import { Identity } from '../../auth/entities/identity.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { Staff } from '../../staff/staff.entity';
import { ApiKey } from './entities/api-key.entity';
import { Webhook } from './entities/webhook.entity';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { ApiLog } from './entities/api-log.entity';
import { ApiUsageDaily } from './entities/api-usage-daily.entity';
import { EventRegistry } from './entities/event-registry.entity';
import { DeveloperApplication } from './entities/developer-application.entity';
import { DeveloperAuditLog } from './entities/developer-audit-log.entity';
import { DeveloperOAuthCode } from './entities/developer-oauth-code.entity';
import { DeveloperAccessToken } from './entities/developer-access-token.entity';
import { ApiKeysService } from './services/api-keys.service';
import { WebhooksService } from './services/webhooks.service';
import { WebhookDeliveryService } from './services/webhook-delivery.service';
import { ApiLogsService } from './services/api-logs.service';
import { UsageService } from './services/usage.service';
import { EventsService } from './services/events.service';
import { ApplicationsService } from './services/applications.service';
import { DeveloperAuditService } from './services/developer-audit.service';
import { ApiLoggingInterceptor } from './services/api-logging.interceptor';
import { DeveloperOverviewController } from './controllers/developer-overview.controller';
import { ApiKeysController } from './controllers/api-keys.controller';
import { WebhooksController } from './controllers/webhooks.controller';
import { EventsController } from './controllers/events.controller';
import { ApiLogsController } from './controllers/api-logs.controller';
import { UsageController } from './controllers/usage.controller';
import { ApplicationsController } from './controllers/applications.controller';
import { OauthController } from './controllers/oauth.controller';
import { DeveloperOwnerGuard } from './guards/developer-owner.guard';

@Module({
  imports: [
    ObservabilityModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: { expiresIn: '1h' },
      }),
      inject: [ConfigService],
    }),
    StaffModule,
    SecurityModule,
    TypeOrmModule.forFeature([
      ApiKey,
      Webhook,
      WebhookDelivery,
      ApiLog,
      ApiUsageDaily,
      EventRegistry,
      DeveloperApplication,
      DeveloperAuditLog,
      DeveloperOAuthCode,
      DeveloperAccessToken,
      Identity,
      StaffMembership,
      Staff,
    ]),
  ],
  controllers: [
    DeveloperOverviewController,
    ApiKeysController,
    WebhooksController,
    EventsController,
    ApiLogsController,
    UsageController,
    ApplicationsController,
    OauthController,
  ],
  providers: [
    ApiKeysService,
    WebhooksService,
    WebhookDeliveryService,
    ApiLogsService,
    UsageService,
    EventsService,
    ApplicationsService,
    DeveloperAuditService,
    DeveloperOwnerGuard,
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiLoggingInterceptor,
    },
  ],
  exports: [
    ApiKeysService,
    WebhooksService,
    WebhookDeliveryService,
    ApiLogsService,
    UsageService,
    EventsService,
    ApplicationsService,
  ],
})
export class DeveloperModule {}
