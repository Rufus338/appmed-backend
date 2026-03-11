import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TenantIsolationMonitoringService } from './tenant-isolation-monitoring.service';
import { TenantIsolationMonitoringCronService } from './tenant-isolation-monitoring-cron.service';
import { AuditModule } from '../../audit/audit.module';
import { AuditLog } from '../../audit/audit.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog]),
    AuditModule,
  ],
  providers: [
    TenantIsolationMonitoringService,
    TenantIsolationMonitoringCronService,
  ],
  exports: [TenantIsolationMonitoringService],
})
export class TenantIsolationMonitoringModule {}

