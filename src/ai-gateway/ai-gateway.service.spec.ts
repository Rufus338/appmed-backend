// src/ai-gateway/ai-gateway.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { HttpException } from '@nestjs/common';
import { AiGatewayService } from './ai-gateway.service';
import {
  AiGatewayRequestLog,
  AiGatewayRequestStatus,
} from './entities/ai-gateway-request-log.entity';
import {
  InstallationAiStatus,
  InstallationRegistry,
  InstallationStatus,
} from '../license-authority/entities/installation-registry.entity';

const INSTALLATION_ID = '11111111-1111-4111-8111-111111111111';
const CREDENTIAL = 'bon-credential';
const hash = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          id: 'req-1',
          choices: [{ message: { content: 'ok' } }],
          usage: { total_tokens: 42 },
        }),
      },
    },
  })),
}));

describe('AiGatewayService', () => {
  let service: AiGatewayService;
  let registryRepo: { findOne: jest.Mock };
  let logRepo: {
    create: jest.Mock;
    save: jest.Mock;
    createQueryBuilder: jest.Mock;
    find: jest.Mock;
  };

  const buildQb = (raw: { requests: string; tokens: string }) => ({
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue(raw),
    getRawMany: jest.fn().mockResolvedValue([]),
  });

  const registryRow = (overrides: Partial<InstallationRegistry> = {}) =>
    ({
      id: 1,
      installationId: INSTALLATION_ID,
      credentialHash: hash(CREDENTIAL),
      status: InstallationStatus.ACTIVE,
      aiStatus: InstallationAiStatus.ACTIVE,
      aiProviderMode: 'CLOUD',
      aiIncludedRequests: null,
      aiMonthlyBudgetUsd: null,
      aiOverageAllowed: false,
      aiExpiresAt: null,
      ...overrides,
    }) as InstallationRegistry;

  const request = {
    model: 'gpt-5-mini',
    messages: [{ role: 'user', content: 'Bonjour' }],
    maxTokens: 100,
  };

  beforeEach(async () => {
    registryRepo = {
      findOne: jest.fn().mockResolvedValue(registryRow()),
    };
    logRepo = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
      createQueryBuilder: jest.fn(() => buildQb({ requests: '0', tokens: '0' })),
      find: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiGatewayService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'AI_GATEWAY_OPENAI_API_KEY') return 'test-key';
              if (key === 'AI_GATEWAY_FORCE_MODEL') return 'gpt-5-mini';
              return undefined;
            }),
          },
        },
        {
          provide: getRepositoryToken(InstallationRegistry),
          useValue: registryRepo,
        },
        {
          provide: getRepositoryToken(AiGatewayRequestLog),
          useValue: logRepo,
        },
      ],
    }).compile();

    service = module.get<AiGatewayService>(AiGatewayService);
  });

  it('est configurée avec une clé fournisseur', () => {
    expect(service.isConfigured()).toBe(true);
  });

  it('exige les en-têtes d’installation', async () => {
    await expect(
      service.complete(null, null, request),
    ).rejects.toThrow();
  });

  it('refuse une installation inconnue', async () => {
    registryRepo.findOne.mockResolvedValue(null);

    await expect(
      service.complete(INSTALLATION_ID, CREDENTIAL, request),
    ).rejects.toThrow();
  });

  it('refuse un credential invalide', async () => {
    await expect(
      service.complete(INSTALLATION_ID, 'mauvais', request),
    ).rejects.toThrow();
  });

  it('refuse une installation révoquée', async () => {
    registryRepo.findOne.mockResolvedValue(
      registryRow({ status: InstallationStatus.REVOKED }),
    );

    await expect(
      service.complete(INSTALLATION_ID, CREDENTIAL, request),
    ).rejects.toThrow();
  });

  it('refuse si le contrat IA est suspendu (et journalise DENIED)', async () => {
    registryRepo.findOne.mockResolvedValue(
      registryRow({ aiStatus: InstallationAiStatus.SUSPENDED }),
    );

    await expect(
      service.complete(INSTALLATION_ID, CREDENTIAL, request),
    ).rejects.toBeInstanceOf(HttpException);

    expect(
      logRepo.save.mock.calls.some(
        (call) =>
          (call[0] as AiGatewayRequestLog).status ===
          AiGatewayRequestStatus.DENIED,
      ),
    ).toBe(true);
  });

  it('refuse au-delà du quota mensuel', async () => {
    registryRepo.findOne.mockResolvedValue(
      registryRow({ aiIncludedRequests: 5, aiOverageAllowed: false }),
    );
    logRepo.createQueryBuilder.mockReturnValue(
      buildQb({ requests: '5', tokens: '1000' }),
    );

    await expect(
      service.complete(INSTALLATION_ID, CREDENTIAL, request),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('relaie au fournisseur et journalise SUCCESS', async () => {
    const result = await service.complete(INSTALLATION_ID, CREDENTIAL, request);

    expect(result.content).toBe('ok');
    expect(result.tokensUsed).toBe(42);
    expect(result.model).toBe('gpt-5-mini');
    expect(
      logRepo.save.mock.calls.some(
        (call) =>
          (call[0] as AiGatewayRequestLog).status ===
          AiGatewayRequestStatus.SUCCESS,
      ),
    ).toBe(true);
  });
});
