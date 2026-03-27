// src/subscription/subscription.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Subscription } from './subscription.entity';
import { SubscriptionEvent } from './subscription-event.entity';
import { SubscriptionIaQuota } from './subscription-ia-quota.entity';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionLimitsService } from './subscription-limits.service';
import { SubscriptionThresholdService } from './subscription-threshold.service';
import { SubscriptionIaQuotaService } from './subscription-ia-quota.service';
import { TrackingService } from './tracking.service';
import { SubscriptionExpirationScheduler } from './subscription-expiration.scheduler';
import { ScheduleGuard } from './guards/schedule.guard';
import { User } from '../user/user.entity';
import { PaymentModule } from '../payment/payment.module';
import { AuthModule } from '../auth/auth.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AuditLog } from '../audit/audit.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Subscription,
      SubscriptionEvent,
      SubscriptionIaQuota,
      User,
      Identity,
      StaffMembership,
      AuditLog,
    ]),
    ConfigModule,
    PaymentModule,
    AuthModule,
    SecurityModule,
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
  controllers: [SubscriptionController],
  providers: [
    SubscriptionService,
    SubscriptionLimitsService,
    SubscriptionThresholdService,
    SubscriptionIaQuotaService,
    TrackingService,
    SubscriptionExpirationScheduler,
    ScheduleGuard,
  ],
  exports: [
    SubscriptionService,
    SubscriptionLimitsService,
    SubscriptionThresholdService,
    SubscriptionIaQuotaService,
    TrackingService,
    ScheduleGuard,
  ],
})
export class SubscriptionModule {}
