// src/deployment/deployment.module.ts
import { forwardRef, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../subscription/subscription.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { SecurityModule } from '../security/security.module';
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
      // ✅ Repositories requis par SecureAuthGuard et MembershipGuard
      // (InstanceController utilise @UseStaffGuards)
      Identity,
      StaffMembership,
    ]),
    // ✅ SecureAuthGuard (@UseStaffGuards) dépend de JwtService
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is required');
        return {
          secret,
          signOptions: {
            expiresIn:
              configService.get<string>('JWT_EXPIRATION') ||
              process.env.JWT_EXPIRATION ||
              '3600s',
          },
        } as any;
      },
    }),
    // ✅ AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    forwardRef(() => SecurityModule),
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
