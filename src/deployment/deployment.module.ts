// src/deployment/deployment.module.ts
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../subscription/subscription.entity';
import { AiServiceContract } from './entities/ai-service-contract.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { DeploymentLicense } from './entities/deployment-license.entity';
import { DeploymentProfile } from './entities/deployment-profile.entity';
import { LicenseAuditLog } from './entities/license-audit-log.entity';
import { DeploymentService } from './deployment.service';
import { BuildInfoService } from './build-info.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import { LicenseService } from './license.service';
import { LicenseHeartbeatService } from './license-heartbeat.service';
import { LicenseVerifierService } from './license/license-verifier.service';
import {
  CLOUD_ENTITLEMENT_PROVIDER,
  PlanConfigCloudEntitlementProvider,
} from './entitlement/cloud-entitlement.provider';
import { EntitlementService } from './entitlement/entitlement.service';
import { AiGatewayClient } from './ai/ai-gateway.client';
import { InstanceController } from './instance.controller';
import { LicenseReadOnlyGuard } from './guards/license-readonly.guard';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      DeploymentProfile,
      DeploymentLicense,
      LicenseAuditLog,
      AiServiceContract,
      AiUsageLog,
      Subscription,
    ]),
  ],
  controllers: [InstanceController],
  providers: [
    LicenseVerifierService,
    InstallFingerprintService,
    DeploymentService,
    BuildInfoService,
    LicenseService,
    LicenseHeartbeatService,
    EntitlementService,
    AiGatewayClient,
    {
      provide: CLOUD_ENTITLEMENT_PROVIDER,
      useClass: PlanConfigCloudEntitlementProvider,
    },
    // ✅ Verrou global : en ON_PREMISE hors VALID/GRACE, écritures bloquées.
    {
      provide: APP_GUARD,
      useClass: LicenseReadOnlyGuard,
    },
  ],
  exports: [
    TypeOrmModule,
    LicenseVerifierService,
    InstallFingerprintService,
    DeploymentService,
    BuildInfoService,
    LicenseService,
    LicenseHeartbeatService,
    EntitlementService,
    AiGatewayClient,
  ],
})
export class DeploymentModule {}
