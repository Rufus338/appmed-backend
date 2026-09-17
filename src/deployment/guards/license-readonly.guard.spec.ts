// src/deployment/guards/license-readonly.guard.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { LicenseReadOnlyGuard } from './license-readonly.guard';
import { DeploymentService } from '../deployment.service';
import { EntitlementService } from '../entitlement/entitlement.service';

const contextFor = (method: string, path: string): ExecutionContext =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ method, path }),
    }),
  }) as unknown as ExecutionContext;

describe('LicenseReadOnlyGuard', () => {
  let guard: LicenseReadOnlyGuard;
  let deploymentService: { isOnPremise: jest.Mock };
  let entitlementService: { isWriteAllowed: jest.Mock };
  let guardEnabled: string;

  beforeEach(async () => {
    guardEnabled = 'true';
    deploymentService = { isOnPremise: jest.fn().mockResolvedValue(true) };
    entitlementService = { isWriteAllowed: jest.fn().mockResolvedValue(false) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseReadOnlyGuard,
        { provide: DeploymentService, useValue: deploymentService },
        { provide: EntitlementService, useValue: entitlementService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'MEDIQORA_READONLY_GUARD_ENABLED' ? guardEnabled : undefined,
            ),
          },
        },
      ],
    }).compile();

    guard = module.get<LicenseReadOnlyGuard>(LicenseReadOnlyGuard);
  });

  it('autorise toujours les lectures (GET)', async () => {
    await expect(
      guard.canActivate(contextFor('GET', '/api/patients')),
    ).resolves.toBe(true);
  });

  it('ne bloque rien en CLOUD', async () => {
    deploymentService.isOnPremise.mockResolvedValue(false);

    await expect(
      guard.canActivate(contextFor('POST', '/api/patients')),
    ).resolves.toBe(true);
  });

  it('bloque les écritures en ON_PREMISE hors VALID/GRACE', async () => {
    await expect(
      guard.canActivate(contextFor('POST', '/api/patients')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('autorise une écriture quand la licence est valide', async () => {
    entitlementService.isWriteAllowed.mockResolvedValue(true);

    await expect(
      guard.canActivate(contextFor('DELETE', '/api/patients/1')),
    ).resolves.toBe(true);
  });

  it("autorise l'activation de licence et l'authentification même en lecture seule", async () => {
    await expect(
      guard.canActivate(contextFor('POST', '/api/instance/license/activate')),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(contextFor('POST', '/api/auth/login')),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(contextFor('POST', '/api/instance/heartbeat')),
    ).resolves.toBe(true);
  });

  it('peut être désactivé par configuration (urgence)', async () => {
    guardEnabled = 'false';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseReadOnlyGuard,
        { provide: DeploymentService, useValue: deploymentService },
        { provide: EntitlementService, useValue: entitlementService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'MEDIQORA_READONLY_GUARD_ENABLED' ? guardEnabled : undefined,
            ),
          },
        },
      ],
    }).compile();

    const disabledGuard = module.get<LicenseReadOnlyGuard>(LicenseReadOnlyGuard);

    await expect(
      disabledGuard.canActivate(contextFor('POST', '/api/patients')),
    ).resolves.toBe(true);
  });

  it('met en cache l’état d’écriture (pas de requête par écriture)', async () => {
    entitlementService.isWriteAllowed.mockResolvedValue(true);

    await guard.canActivate(contextFor('POST', '/api/patients'));
    await guard.canActivate(contextFor('POST', '/api/consultations'));

    expect(entitlementService.isWriteAllowed).toHaveBeenCalledTimes(1);
  });
});
