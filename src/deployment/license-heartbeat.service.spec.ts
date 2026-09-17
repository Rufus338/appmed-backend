// src/deployment/license-heartbeat.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import axios from 'axios';
import { LicenseHeartbeatService } from './license-heartbeat.service';
import { BuildInfoService } from './build-info.service';
import { DeploymentService } from './deployment.service';
import { LicenseService } from './license.service';
import { AiServiceContract } from './entities/ai-service-contract.entity';
import { LicenseAuditLog } from './entities/license-audit-log.entity';
import { DeploymentMode } from './entities/deployment-profile.entity';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('LicenseHeartbeatService', () => {
  let service: LicenseHeartbeatService;
  let configValues: Record<string, string | undefined>;
  let deploymentService: {
    isOnPremise: jest.Mock;
    getEffectiveProfile: jest.Mock;
    touchLastSeen: jest.Mock;
  };
  let licenseService: { revokeActive: jest.Mock; activate: jest.Mock };
  let aiContractRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let auditRepo: { create: jest.Mock; save: jest.Mock; find: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockedAxios.post = jest.fn();

    configValues = {
      MEDIQORA_LICENSE_SERVER_URL: 'https://license.mediqora.test',
      MEDIQORA_LICENSE_SERVER_CREDENTIAL: 'cred-123',
    };

    deploymentService = {
      isOnPremise: jest.fn().mockResolvedValue(true),
      getEffectiveProfile: jest.fn().mockResolvedValue({
        deploymentMode: DeploymentMode.ON_PREMISE,
        installationId: 'inst-1',
        licenseGenerationHwm: 2,
        licenseState: 'VALID',
      }),
      touchLastSeen: jest.fn().mockResolvedValue(undefined),
    };

    licenseService = {
      revokeActive: jest.fn().mockResolvedValue(true),
      activate: jest.fn().mockResolvedValue({}),
    };

    aiContractRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };

    auditRepo = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
      find: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseHeartbeatService,
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => configValues[key]) },
        },
        { provide: DeploymentService, useValue: deploymentService },
        { provide: LicenseService, useValue: licenseService },
        {
          provide: BuildInfoService,
          useValue: {
            getBuildInfo: () => ({
              version: '1.2.3',
              fingerprint: 'build-fp-abc',
            }),
          },
        },
        {
          provide: getRepositoryToken(AiServiceContract),
          useValue: aiContractRepo,
        },
        {
          provide: getRepositoryToken(LicenseAuditLog),
          useValue: auditRepo,
        },
      ],
    }).compile();

    service = module.get<LicenseHeartbeatService>(LicenseHeartbeatService);
  });

  it('est ignoré si non configuré', async () => {
    configValues = {};

    const result = await service.runHeartbeat();

    expect(result.skipped).toBe(true);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('est ignoré en CLOUD', async () => {
    deploymentService.isOnPremise.mockResolvedValue(false);

    const result = await service.runHeartbeat();

    expect(result.skipped).toBe(true);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('synchronise le contrat IA et met à jour lastSeen en cas de succès', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        aiContract: {
          status: 'ACTIVE',
          includedRequests: 2000,
          monthlyBudgetUsd: 300,
        },
      },
    });

    const result = await service.runHeartbeat();

    expect(result.ok).toBe(true);
    expect(deploymentService.touchLastSeen).toHaveBeenCalled();
    expect(aiContractRepo.save).toHaveBeenCalledTimes(1);
    const saved = aiContractRepo.save.mock.calls[0][0];
    expect(saved.status).toBe('ACTIVE');
    expect(saved.includedRequests).toBe(2000);
    expect(saved.monthlyBudgetUsd).toBe(300);

    const body = (mockedAxios.post as jest.Mock).mock.calls[0][1] as {
      appVersion: string;
      buildFingerprint: string;
    };
    expect(body.appVersion).toBe('1.2.3');
    expect(body.buildFingerprint).toBe('build-fp-abc');
  });

  it('remonte les anomalies suspectes au cloud', async () => {
    mockedAxios.post.mockResolvedValue({ data: {} });
    auditRepo.find.mockResolvedValue([
      {
        event: 'SIGNATURE_INVALID',
        licenseId: 'LIC-1',
        metadata: { reason: 'signature invalide' },
        createdAt: new Date('2026-09-17T10:00:00.000Z'),
      },
    ]);

    const result = await service.runHeartbeat();

    expect(result.ok).toBe(true);
    const body = (mockedAxios.post as jest.Mock).mock.calls[0][1] as {
      anomalies: Array<{ type: string }>;
    };
    expect(body.anomalies).toHaveLength(1);
    expect(body.anomalies[0]?.type).toBe('SIGNATURE_INVALID');
  });

  it('révoque la licence quand MediQora le signale', async () => {
    mockedAxios.post.mockResolvedValue({ data: { revoked: true } });

    const result = await service.runHeartbeat();

    expect(result.ok).toBe(true);
    expect(licenseService.revokeActive).toHaveBeenCalled();
  });

  it('ne met pas à jour lastSeen en cas d’échec (pas de blocage clinique)', async () => {
    mockedAxios.post.mockRejectedValue(new Error('network down'));

    const result = await service.runHeartbeat();

    expect(result.ok).toBe(false);
    expect(deploymentService.touchLastSeen).not.toHaveBeenCalled();
    expect(auditRepo.save).toHaveBeenCalledTimes(1);
    expect(auditRepo.save.mock.calls[0][0].event).toBe('HEARTBEAT_FAILED');
  });
});
