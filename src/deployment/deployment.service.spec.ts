// src/deployment/deployment.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DeploymentService } from './deployment.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import {
  DeploymentMode,
  DeploymentProfile,
  LicenseState,
} from './entities/deployment-profile.entity';

describe('DeploymentService', () => {
  let service: DeploymentService;
  let repo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let envMode: string | undefined;

  const buildModule = async () => {
    repo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 1, ...value })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeploymentService,
        InstallFingerprintService,
        {
          provide: getRepositoryToken(DeploymentProfile),
          useValue: repo,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'MEDIQORA_DEPLOYMENT_MODE' ? envMode : undefined,
            ),
          },
        },
      ],
    }).compile();

    service = module.get<DeploymentService>(DeploymentService);
  };

  beforeEach(() => {
    envMode = undefined;
  });

  it('retourne CLOUD quand aucun profil n’existe (rétrocompatibilité SaaS)', async () => {
    await buildModule();

    expect(await service.getMode()).toBe(DeploymentMode.CLOUD);
    expect(await service.isCloud()).toBe(true);
    expect(await service.isOnPremise()).toBe(false);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('utilise ON_PREMISE depuis l’environnement sans créer de ligne', async () => {
    envMode = 'ON_PREMISE';
    await buildModule();

    expect(await service.getMode()).toBe(DeploymentMode.ON_PREMISE);

    const profile = await service.getEffectiveProfile();
    expect(profile.deploymentMode).toBe(DeploymentMode.ON_PREMISE);
    expect(profile.licenseState).toBe(LicenseState.UNLICENSED);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('getOrCreateProfile persiste le profil au premier accès', async () => {
    envMode = 'ON_PREMISE';
    await buildModule();

    const profile = await service.getOrCreateProfile();

    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(profile.deploymentMode).toBe(DeploymentMode.ON_PREMISE);
    expect(profile.licenseGenerationHwm).toBe(0);
    expect(profile.installationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(profile.installFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('bumpGenerationHwm ne régresse jamais', async () => {
    await buildModule();
    repo.findOne.mockResolvedValue({
      id: 1,
      deploymentMode: DeploymentMode.ON_PREMISE,
      licenseGenerationHwm: 5,
      licenseState: LicenseState.VALID,
    });

    await service.bumpGenerationHwm(3);

    expect(repo.save).not.toHaveBeenCalled();
  });
});
