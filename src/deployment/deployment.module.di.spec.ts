// src/deployment/deployment.module.di.spec.ts
// Validation de la résolution DI (aucun cycle) du DeploymentModule.
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Subscription } from '../subscription/subscription.entity';
import { DeploymentModule } from './deployment.module';
import { DeploymentService } from './deployment.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import { LicenseService } from './license.service';
import { LicenseHeartbeatService } from './license-heartbeat.service';
import { LicenseVerifierService } from './license/license-verifier.service';
import { EntitlementService } from './entitlement/entitlement.service';
import { AiGatewayClient } from './ai/ai-gateway.client';
import { AiServiceContract } from './entities/ai-service-contract.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { DeploymentLicense } from './entities/deployment-license.entity';
import { DeploymentProfile } from './entities/deployment-profile.entity';
import { LicenseAuditLog } from './entities/license-audit-log.entity';
import {
  CLOUD_ENTITLEMENT_PROVIDER,
  PlanConfigCloudEntitlementProvider,
} from './entitlement/cloud-entitlement.provider';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { TenantIsolationGuard } from '../common/guards/tenant-isolation.guard';
import { DepartmentScopeGuard } from '../staff/guards/department-scope.guard';
import { RoleBasedGuard } from '../security/guards/role-based.guard';

const ALLOW_ALL_GUARD = { canActivate: () => true };

describe('DeploymentModule (DI)', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    const fakeRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((value: unknown) => value),
      save: jest.fn(async (value: unknown) => value),
      update: jest.fn(),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const repositories = [
      DeploymentProfile,
      DeploymentLicense,
      LicenseAuditLog,
      AiServiceContract,
      AiUsageLog,
      Subscription,
    ];

    let builder = Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DeploymentModule],
    });

    for (const entity of repositories) {
      builder = builder
        .overrideProvider(getRepositoryToken(entity))
        .useValue(fakeRepo);
    }

    for (const guard of [
      SecureAuthGuard,
      MembershipGuard,
      TenantIsolationGuard,
      DepartmentScopeGuard,
      RoleBasedGuard,
    ]) {
      builder = builder.overrideGuard(guard).useValue(ALLOW_ALL_GUARD);
    }

    moduleRef = await builder.compile();
  });

  afterAll(async () => {
    await moduleRef?.close();
  });

  it('résout tous les providers du module sans cycle', () => {
    expect(moduleRef.get(DeploymentService)).toBeDefined();
    expect(moduleRef.get(InstallFingerprintService)).toBeDefined();
    expect(moduleRef.get(LicenseVerifierService)).toBeDefined();
    expect(moduleRef.get(LicenseService)).toBeDefined();
    expect(moduleRef.get(LicenseHeartbeatService)).toBeDefined();
    expect(moduleRef.get(EntitlementService)).toBeDefined();
    expect(moduleRef.get(AiGatewayClient)).toBeDefined();
  });

  it('fournit le provider CLOUD par défaut', () => {
    expect(moduleRef.get(CLOUD_ENTITLEMENT_PROVIDER)).toBeInstanceOf(
      PlanConfigCloudEntitlementProvider,
    );
  });
});
