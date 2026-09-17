// src/license-authority/license-authority.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InstallationHeartbeatController } from './installation-heartbeat.controller';
import { InstallationRegistry } from './entities/installation-registry.entity';
import { InstallationAnomaly } from './entities/installation-anomaly.entity';
import { LicenseAuthorityController } from './license-authority.controller';
import { LicenseAuthorityService } from './license-authority.service';
import { OwnerAdminGuard } from '../common/guards/owner-admin.guard';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([InstallationRegistry, InstallationAnomaly]),
  ],
  controllers: [LicenseAuthorityController, InstallationHeartbeatController],
  providers: [LicenseAuthorityService, OwnerAdminGuard],
  exports: [LicenseAuthorityService, TypeOrmModule],
})
export class LicenseAuthorityModule {}
