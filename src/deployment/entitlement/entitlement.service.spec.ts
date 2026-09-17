// src/deployment/entitlement/entitlement.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EntitlementService } from './entitlement.service';
import { CLOUD_ENTITLEMENT_PROVIDER } from './cloud-entitlement.provider';
import {
  EntitlementFeatures,
  EntitlementModule,
} from './entitlement.types';
import { DeploymentService } from '../deployment.service';
import { LicenseService } from '../license.service';
import {
  DeploymentMode,
  LicenseState,
} from '../entities/deployment-profile.entity';
import {
  AiServiceContract,
  AiServiceContractStatus,
} from '../entities/ai-service-contract.entity';

const CLOUD_FEATURES: EntitlementFeatures = {
  patients: true,
  consultations: true,
  hospitalizations: true,
  pharmacy: true,
  messaging: true,
  schedule: true,
  reports: true,
  ai: true,
};

describe('EntitlementService', () => {
  let service: EntitlementService;
  let deploymentService: {
    getMode: jest.Mock;
    getEffectiveProfile: jest.Mock;
  };
  let licenseService: { getEffectiveEntitlements: jest.Mock };
  let cloudProvider: {
    getFeatures: jest.Mock;
    getLimits: jest.Mock;
    getAiAllowance: jest.Mock;
    isWriteAllowed: jest.Mock;
  };
  let aiContractRepo: { findOne: jest.Mock };

  const buildModule = async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EntitlementService,
        { provide: DeploymentService, useValue: deploymentService },
        { provide: LicenseService, useValue: licenseService },
        { provide: CLOUD_ENTITLEMENT_PROVIDER, useValue: cloudProvider },
        {
          provide: getRepositoryToken(AiServiceContract),
          useValue: aiContractRepo,
        },
      ],
    }).compile();

    service = module.get<EntitlementService>(EntitlementService);
  };

  beforeEach(async () => {
    deploymentService = {
      getMode: jest.fn().mockResolvedValue(DeploymentMode.CLOUD),
      getEffectiveProfile: jest.fn().mockResolvedValue({
        deploymentMode: DeploymentMode.CLOUD,
        licenseState: LicenseState.UNLICENSED,
        installationId: null,
      }),
    };

    licenseService = {
      getEffectiveEntitlements: jest.fn().mockResolvedValue({
        licenseState: LicenseState.VALID,
        licenseId: 'LIC-1',
        expiresAt: null,
        graceEndsAt: null,
        generation: 1,
        features: {},
        limits: {},
        ai: null,
        writeAllowed: true,
      }),
    };

    cloudProvider = {
      getFeatures: jest.fn().mockResolvedValue(CLOUD_FEATURES),
      getLimits: jest.fn().mockResolvedValue({
        [EntitlementModule.STAFF]: 10,
        [EntitlementModule.PATIENTS]: 120,
        [EntitlementModule.CONSULTATIONS]: 200,
        [EntitlementModule.HOSPITALIZATIONS]: 100,
        [EntitlementModule.SURGERIES]: 50,
        [EntitlementModule.FOLLOWUPS]: 100,
      }),
      getAiAllowance: jest.fn().mockResolvedValue({
        enabled: true,
        includedRequests: 100,
        monthlyBudgetUsd: null,
        overageAllowed: false,
        modules: ['IA_CONSULTATIONS'],
        source: 'CLOUD_SUBSCRIPTION',
      }),
      isWriteAllowed: jest.fn().mockResolvedValue(true),
    };

    aiContractRepo = { findOne: jest.fn().mockResolvedValue(null) };

    await buildModule();
  });

  // =========================== BRANCHE CLOUD ===========================

  it('CLOUD: délègue aux abonnements SaaS existants', async () => {
    const snapshot = await service.getSnapshot(42);

    expect(snapshot.source).toBe('CLOUD');
    expect(snapshot.deploymentMode).toBe(DeploymentMode.CLOUD);
    expect(snapshot.writeAllowed).toBe(true);
    expect(snapshot.limits[EntitlementModule.STAFF]).toBe(10);
    expect(snapshot.features.schedule).toBe(true);
    expect(snapshot.ai.source).toBe('CLOUD_SUBSCRIPTION');
    expect(await service.getLimit(42, EntitlementModule.PATIENTS)).toBe(120);
    expect(await service.can(42, 'ai')).toBe(true);
    expect(licenseService.getEffectiveEntitlements).not.toHaveBeenCalled();
  });

  it('CLOUD: propage le refus d’écriture (abonnement expiré)', async () => {
    cloudProvider.isWriteAllowed.mockResolvedValue(false);

    expect(await service.isWriteAllowed(42)).toBe(false);
  });

  // ======================== BRANCHE ON_PREMISE ========================

  const useOnPremise = () => {
    deploymentService.getMode.mockResolvedValue(DeploymentMode.ON_PREMISE);
    deploymentService.getEffectiveProfile.mockResolvedValue({
      deploymentMode: DeploymentMode.ON_PREMISE,
      licenseState: LicenseState.VALID,
      installationId: 'inst-1',
    });
  };

  it('ON_PREMISE: droits issus de la licence, sans limites SaaS', async () => {
    useOnPremise();
    licenseService.getEffectiveEntitlements.mockResolvedValue({
      licenseState: LicenseState.VALID,
      licenseId: 'LIC-OP-1',
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      graceEndsAt: new Date('2027-01-31T00:00:00.000Z'),
      generation: 3,
      features: { pharmacy: true, schedule: true },
      limits: {},
      ai: { enabled: true, includedRequests: 2000, monthlyBudgetUsd: 300 },
      writeAllowed: true,
    });

    const snapshot = await service.getSnapshot(42);

    expect(snapshot.source).toBe('ON_PREMISE');
    expect(snapshot.licenseId).toBe('LIC-OP-1');
    expect(snapshot.limits[EntitlementModule.STAFF]).toBe(-1);
    expect(snapshot.limits[EntitlementModule.CONSULTATIONS]).toBe(-1);
    expect(snapshot.features.pharmacy).toBe(true);
    expect(snapshot.features.ai).toBe(true);
    expect(snapshot.writeAllowed).toBe(true);
    expect(cloudProvider.getFeatures).not.toHaveBeenCalled();
  });

  it('ON_PREMISE: carte features absente accorde tous les modules', async () => {
    useOnPremise();

    const snapshot = await service.getSnapshot(42);

    expect(snapshot.features.patients).toBe(true);
    expect(snapshot.features.pharmacy).toBe(true);
    expect(snapshot.features.schedule).toBe(true);
  });

  it('ON_PREMISE: contrat IA SUSPENDED coupe l’IA sans bloquer le clinique', async () => {
    useOnPremise();
    licenseService.getEffectiveEntitlements.mockResolvedValue({
      licenseState: LicenseState.VALID,
      licenseId: 'LIC-OP-2',
      expiresAt: null,
      graceEndsAt: null,
      generation: 1,
      features: {},
      limits: {},
      ai: { enabled: true, includedRequests: 2000 },
      writeAllowed: true,
    });
    aiContractRepo.findOne.mockResolvedValue({
      installationId: 'inst-1',
      status: AiServiceContractStatus.SUSPENDED,
      expiresAt: null,
      overageAllowed: false,
      includedRequests: 2000,
      monthlyBudgetUsd: null,
    });

    const snapshot = await service.getSnapshot(42);

    expect(snapshot.ai.enabled).toBe(false);
    expect(snapshot.ai.source).toBe('AI_CONTRACT');
    expect(snapshot.writeAllowed).toBe(true);
    expect(snapshot.features.patients).toBe(true);
  });

  it('ON_PREMISE: licence READ_ONLY bloque les écritures', async () => {
    useOnPremise();
    licenseService.getEffectiveEntitlements.mockResolvedValue({
      licenseState: LicenseState.READ_ONLY,
      licenseId: 'LIC-OP-3',
      expiresAt: new Date('2026-01-01T00:00:00.000Z'),
      graceEndsAt: new Date('2026-01-31T00:00:00.000Z'),
      generation: 1,
      features: {},
      limits: {},
      ai: { enabled: true },
      writeAllowed: false,
    });

    const snapshot = await service.getSnapshot(42);

    expect(snapshot.writeAllowed).toBe(false);
    expect(snapshot.licenseState).toBe(LicenseState.READ_ONLY);
  });
});
