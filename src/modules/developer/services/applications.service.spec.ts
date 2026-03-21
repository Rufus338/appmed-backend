import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ApplicationsService } from './applications.service';
import { DeveloperEnvironment } from '../entities/api-key.entity';

describe('ApplicationsService', () => {
  const appRepo = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
  } as any;

  const oauthCodeRepo = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
  } as any;

  const accessTokenRepo = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
  } as any;

  const configService = {
    get: jest.fn((key: string, fallback?: string) => {
      if (key === 'OAUTH_APPS_PEPPER') return 'test-pepper';
      return fallback;
    }),
  } as unknown as ConfigService;

  const auditService = {
    log: jest.fn(async () => undefined),
  } as any;

  let service: ApplicationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApplicationsService(
      appRepo,
      oauthCodeRepo,
      accessTokenRepo,
      configService,
      auditService,
    );
  });

  it('issueAuthorizationCode doit générer un code valide', async () => {
    appRepo.findOne.mockResolvedValue({
      id: 'app-1',
      clientId: 'app_test_123',
      clientSecretHash: (service as any).hashSecret('secret-123'),
      grantTypes: ['authorization_code', 'client_credentials'],
      redirectUris: ['https://example.com/callback'],
      scopes: ['patients.read', 'patients.write'],
      environment: DeveloperEnvironment.SANDBOX,
      isActive: true,
    });

    const result = await service.issueAuthorizationCode({
      clientId: 'app_test_123',
      clientSecret: 'secret-123',
      redirectUri: 'https://example.com/callback',
      scopes: ['patients.read'],
      subjectId: 'user-1',
      state: 'abc',
    });

    expect(result.codeType).toBe('authorization_code');
    expect(result.expiresIn).toBe(600);
    expect(typeof result.code).toBe('string');
    expect(oauthCodeRepo.save).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalled();
  });

  it('issueAuthorizationCode doit refuser une scope invalide', async () => {
    appRepo.findOne.mockResolvedValue({
      id: 'app-1',
      clientId: 'app_test_123',
      clientSecretHash: (service as any).hashSecret('secret-123'),
      grantTypes: ['authorization_code'],
      redirectUris: ['https://example.com/callback'],
      scopes: ['patients.read'],
      environment: DeveloperEnvironment.SANDBOX,
      isActive: true,
    });

    await expect(
      service.issueAuthorizationCode({
        clientId: 'app_test_123',
        clientSecret: 'secret-123',
        redirectUri: 'https://example.com/callback',
        scopes: ['examens.write'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('createClientCredentialsToken doit émettre un token bearer', async () => {
    appRepo.findOne.mockResolvedValue({
      id: 'app-2',
      clientId: 'app_test_456',
      clientSecretHash: (service as any).hashSecret('secret-456'),
      grantTypes: ['client_credentials'],
      redirectUris: [],
      scopes: ['patients.read'],
      environment: DeveloperEnvironment.SANDBOX,
      isActive: true,
    });

    const result = await service.createClientCredentialsToken({
      clientId: 'app_test_456',
      clientSecret: 'secret-456',
      scopes: ['patients.read'],
    });

    expect(result.tokenType).toBe('Bearer');
    expect(result.expiresIn).toBe(3600);
    expect(result.scope).toBe('patients.read');
    expect(accessTokenRepo.save).toHaveBeenCalled();
  });
});
