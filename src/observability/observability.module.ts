import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ObservabilityController } from './observability.controller';
import { PerformanceMonitorService } from './performance-monitor.service';
import { PrometheusMetricsService } from './prometheus-metrics.service';
import { RedisCacheModule } from '../cache/redis-cache.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditLog } from '../audit/audit.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    ConfigModule,
    RedisCacheModule,
    TypeOrmModule.forFeature([AuditLog, Identity, StaffMembership]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
  ],
  controllers: [ObservabilityController],
  providers: [
    PerformanceMonitorService,
    PrometheusMetricsService,
    LegacyCompatibilityService,
  ],
  exports: [
    PerformanceMonitorService,
    PrometheusMetricsService,
    LegacyCompatibilityService,
  ],
})
export class ObservabilityModule {}
