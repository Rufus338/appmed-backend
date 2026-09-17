// src/subscription/subscription.module.ts
import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { Subscription } from './subscription.entity';
import { SubscriptionEvent } from './subscription-event.entity';
import { SubscriptionIaQuota } from './subscription-ia-quota.entity';
import { NotificationLog } from './notification-log.entity';
import { BusinessMetric } from './business-metric.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { QuotaExtension } from './quota-extension.entity';
import { QuotaUsage } from './quota-usage.entity';
import { PlanHistory } from './plan-history.entity';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionLimitsService } from './subscription-limits.service';
import { SubscriptionThresholdService } from './subscription-threshold.service';
import { SubscriptionIaQuotaService } from './subscription-ia-quota.service';
import { TrackingService } from './tracking.service';
import { SubscriptionExpirationScheduler } from './subscription-expiration.scheduler';
import { ScheduleGuard } from './guards/schedule.guard';
import { SubscriptionPlanService } from './services/subscription-plan.service';
import { QuotaExtensionService } from './services/quota-extension.service';
import { QuotaUsageService } from './services/quota-usage.service';
import { QuotaResetScheduler } from './services/quota-reset.scheduler';
import { SubscriptionPlanInitializer } from './subscription-plan.initializer';
import { User } from '../user/user.entity';
import { AuthModule } from '../auth/auth.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AuditLog } from '../audit/audit.entity';
import { QuotaModule } from '../quota/quota.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { NotificationModule } from '../notification/notification.module';
import { EmailModule } from '../email/email.module';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { SubscriptionMonthlyReportService } from './services/subscription-monthly-report.service';
import { PaymentWebhookService } from './services/payment-webhook.service';
import { EmailService } from '../email/email.service';

import { PaymentWebhookController } from './controllers/payment-webhook.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subscription,
      SubscriptionEvent,
      SubscriptionIaQuota,
      NotificationLog,
      BusinessMetric,
      SubscriptionPlan,
      QuotaExtension,
      QuotaUsage,
      PlanHistory,
      User,
      Identity,
      StaffMembership,
      ActeChirurgical,
      AuditLog,
    ]),
    ScheduleModule.forRoot(),
    ConfigModule,
    AuthModule,
    SecurityModule,
    QuotaModule,
    forwardRef(() => DeploymentModule),
    NotificationModule,
    EmailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret:
          cs.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: cs.get<string>('JWT_EXPIRATION') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [
    SubscriptionController,
    PaymentWebhookController,
  ],
  providers: [
    SubscriptionService,
    SubscriptionLimitsService,
    SubscriptionThresholdService,
    SubscriptionIaQuotaService,
    TrackingService,
    SubscriptionExpirationScheduler,
    ScheduleGuard,
    SubscriptionPlanService,
    QuotaExtensionService,
    QuotaUsageService,
    QuotaResetScheduler,
    SubscriptionPlanInitializer,
    SubscriptionMonthlyReportService,
    PaymentWebhookService,
  ],
  exports: [
    SubscriptionService,
    SubscriptionLimitsService,
    SubscriptionThresholdService,
    SubscriptionIaQuotaService,
    TrackingService,
    ScheduleGuard,
    SubscriptionPlanService,
    QuotaExtensionService,
    QuotaUsageService,
    PaymentWebhookService,
    SubscriptionMonthlyReportService,
  ],
})
export class SubscriptionModule {}
