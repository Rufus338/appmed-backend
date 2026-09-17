import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { Subscription } from '../subscription/subscription.entity';
import { QuotaUsage } from './entities/quota-usage.entity';
import { QuotaOverride } from './entities/quota-override.entity';
import { QuotaOverrideLog } from './entities/quota-override-log.entity';
import { IdempotencyRecord } from './entities/idempotency-record.entity';
import { QuotaService } from './services/quota.service';
import { QuotaGuard } from './guards/quota.guard';
import { QuotaResetScheduler } from './quota-reset.scheduler';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';
import { DeploymentModule } from '../deployment/deployment.module';

@Module({
  imports: [
    ConfigModule,
    // ✅ forwardRef : DeploymentModule dépend de SecurityModule, dont la chaîne
    // atteint StaffModule -> QuotaModule (cycle explicite).
    forwardRef(() => DeploymentModule),
    TypeOrmModule.forFeature([
      Subscription,
      QuotaUsage,
      QuotaOverride,
      QuotaOverrideLog,
      IdempotencyRecord,
      StaffMembership,
      User,
    ]),
  ],
  providers: [QuotaService, QuotaGuard, QuotaResetScheduler],
  exports: [QuotaService, QuotaGuard],
})
export class QuotaModule {}
