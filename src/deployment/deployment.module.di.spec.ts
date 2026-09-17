// src/deployment/deployment.module.di.spec.ts
// Validation de la résolution DI (aucun cycle) du DeploymentModule.
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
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
import { JwtModule } from '@nestjs/jwt';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { SecurityModule } from '../security/security.module';

const ALLOW_ALL_GUARD = { canActivate: () => true };

/**
 * Stub de SecurityModule : on vérifie la résolution DI de DeploymentModule
 * lui-même, pas celle de toute l'application (qui est couverte par le démarrage
 * réel). Sans ce stub, la chaîne SecurityModule -> AuditModule -> StaffModule ->
 * QuotaModule entraîne tout le graphe applicatif.
 */
@Module({})
class SecurityStubModule {}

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
      // Ajoutés par la correction des guards (@UseStaffGuards)
      Identity,
      StaffMembership,
    ];

    let builder = Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), DeploymentModule],
    })
      .overrideModule(SecurityModule)
      .useModule(SecurityStubModule);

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

/**
 * 🛡️ Régression : `InstanceController` utilise `@UseStaffGuards()`, donc
 * `DeploymentModule` doit fournir de quoi instancier la pile de guards
 * (JwtService, repositories Identity/StaffMembership, AccessDecisionService,
 * BreakGlassService). Sans cela, l'application ne démarre pas — et le test
 * ci-dessus ne le voyait pas, car il remplaçait les guards.
 */
describe('DeploymentModule — dépendances des guards (@UseStaffGuards)', () => {
  const imports: any[] = Reflect.getMetadata('imports', DeploymentModule) ?? [];

  const flatImports = imports.map((entry) =>
    entry && typeof entry === 'object' && 'forwardRef' in entry
      ? entry.forwardRef()
      : entry,
  );

  it('importe SecurityModule (AccessDecisionService, BreakGlassService)', () => {
    expect(flatImports).toContain(SecurityModule);
  });

  it('importe JwtModule (JwtService requis par SecureAuthGuard)', () => {
    expect(
      flatImports.some(
        (entry) => entry && typeof entry === 'object' && entry.module === JwtModule,
      ),
    ).toBe(true);
  });

  it('enregistre les repositories Identity et StaffMembership', () => {
    const repositoryTokens = new Set<unknown>();
    for (const entry of flatImports) {
      if (entry && typeof entry === 'object' && Array.isArray(entry.providers)) {
        for (const provider of entry.providers) {
          if (
            provider &&
            typeof provider === 'object' &&
            typeof provider.provide === 'string'
          ) {
            repositoryTokens.add(provider.provide);
          }
        }
      }
    }

    const identityToken = getRepositoryToken(Identity) as unknown;
    const membershipToken = getRepositoryToken(StaffMembership) as unknown;
    expect(repositoryTokens.has(identityToken)).toBe(true);
    expect(repositoryTokens.has(membershipToken)).toBe(true);
  });
});
