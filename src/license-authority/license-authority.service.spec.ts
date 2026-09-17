// src/license-authority/license-authority.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createHash, generateKeyPairSync } from 'crypto';
import { LicenseAuthorityService } from './license-authority.service';
import {
  InstallationAiStatus,
  InstallationRegistry,
  InstallationStatus,
} from './entities/installation-registry.entity';
import { InstallationAnomaly } from './entities/installation-anomaly.entity';
import { LicenseVerifierService } from '../deployment/license/license-verifier.service';

const KEY_ID = 'mediqora-authority-test';
const ARMOR_BEGIN = '-----BEGIN MEDIQORA LICENSE-----';
const ARMOR_END = '-----END MEDIQORA LICENSE-----';
const hash = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

describe('LicenseAuthorityService', () => {
  let service: LicenseAuthorityService;
  let registryRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let publicKeyBase64: string | null = null;
  let approvedFingerprints: string | undefined;
  let anomalyRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  const build = async (configured = true) => {
    let privateKeyBase64 = '';
    if (configured) {
      const pair = generateKeyPairSync('ed25519');
      privateKeyBase64 = pair.privateKey
        .export({ format: 'der', type: 'pkcs8' })
        .toString('base64');
      publicKeyBase64 = pair.publicKey
        .export({ format: 'der', type: 'spki' })
        .toString('base64');
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseAuthorityService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'MEDIQORA_LICENSE_AUTHORITY_PRIVATE_KEY') {
                return privateKeyBase64;
              }
              if (key === 'MEDIQORA_LICENSE_KEY_ID') {
                return KEY_ID;
              }
              if (key === 'MEDIQORA_APPROVED_BUILD_FINGERPRINTS') {
                return approvedFingerprints;
              }
              return undefined;
            }),
          },
        },
        {
          provide: getRepositoryToken(InstallationRegistry),
          useValue: registryRepo,
        },
        {
          provide: getRepositoryToken(InstallationAnomaly),
          useValue: anomalyRepo,
        },
      ],
    }).compile();

    service = module.get<LicenseAuthorityService>(LicenseAuthorityService);
  };

  const registryRow = (overrides: Partial<InstallationRegistry> = {}) =>
    ({
      id: 1,
      installationId: '11111111-1111-4111-8111-111111111111',
      structurePublicId: null,
      installFingerprint: null,
      instanceName: null,
      contactEmail: null,
      credentialHash: '',
      status: InstallationStatus.ACTIVE,
      licenseGeneration: 0,
      lastLicenseId: null,
      pendingLicenseFile: null,
      aiStatus: InstallationAiStatus.SUSPENDED,
      aiProviderMode: 'CLOUD',
      aiIncludedRequests: null,
      aiMonthlyBudgetUsd: null,
      aiOverageAllowed: false,
      aiExpiresAt: null,
      lastSeenAt: null,
      notes: null,
      ...overrides,
    }) as InstallationRegistry;

  beforeEach(() => {
    approvedFingerprints = undefined;
    anomalyRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
      find: jest.fn().mockResolvedValue([]),
    };
    registryRepo = {
      findOne: jest.fn().mockResolvedValue(registryRow()),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
  });

  it('est non configurée sans clé privée', async () => {
    await build(false);
    expect(service.isConfigured()).toBe(false);
    expect(() => service.getConfig()).not.toThrow();
    expect(service.getConfig().publicKey).toBeNull();
  });

  it('dérive une clé publique exploitable par le vérificateur on-premise', async () => {
    await build(true);
    const config = service.getConfig();

    expect(config.configured).toBe(true);
    expect(config.keyId).toBe(KEY_ID);
    expect(config.publicKey).toBeTruthy();

    const issued = await service.issueLicense({
      installationId: '11111111-1111-4111-8111-111111111111',
      durationDays: 30,
      features: { pharmacy: true },
      aiEntitlement: { enabled: true, includedRequests: 1000 },
    });

    const inner = issued.licenseFile
      .replace(ARMOR_BEGIN, '')
      .replace(ARMOR_END, '')
      .trim();
    const envelope = JSON.parse(
      Buffer.from(inner, 'base64').toString('utf8'),
    ) as { keyId: string; payloadRaw: string; signature: string };

    const verifier = new LicenseVerifierService({
      get: jest.fn((key: string) =>
        key === 'MEDIQORA_LICENSE_PUBLIC_KEYS'
          ? JSON.stringify({ [config.keyId]: config.publicKey })
          : undefined,
      ),
    } as any);

    const result = verifier.verify(envelope, {
      installationId: '11111111-1111-4111-8111-111111111111',
    });

    expect(result.valid).toBe(true);
    expect(result.payload?.features?.pharmacy).toBe(true);
    expect(issued.generation).toBe(1);
  });

  it('enregistre une installation et ne stocke que le hash du credential', async () => {
    await build(true);
    registryRepo.findOne.mockResolvedValue(null);

    const result = await service.registerInstallation({
      structurePublicId: '22222222-2222-4222-8222-222222222222',
    });

    expect(result.credential).toHaveLength(64);
    const saved = registryRepo.save.mock.calls[0][0] as InstallationRegistry;
    expect(saved.credentialHash).toHaveLength(64);
    expect(saved.credentialHash).not.toBe(result.credential);
    expect(saved.installationId).toBeTruthy();
  });

  it('refuse un heartbeat avec un credential invalide', async () => {
    await build(true);
    registryRepo.findOne.mockResolvedValue(
      registryRow({ credentialHash: 'a'.repeat(64) }),
    );

    await expect(
      service.handleHeartbeat({
        installationId: '11111111-1111-4111-8111-111111111111',
        credential: 'mauvais-credential',
      }),
    ).rejects.toThrow();
  });

  it('retourne le contrat IA et pousse une licence en attente', async () => {
    await build(true);
    const pending = '-----BEGIN MEDIQORA LICENSE-----\nQUJD\n-----END MEDIQORA LICENSE-----';

    registryRepo.findOne.mockResolvedValue(
      registryRow({
        credentialHash: hash('bon-credential'),
        aiStatus: InstallationAiStatus.ACTIVE,
        aiIncludedRequests: 2000,
        pendingLicenseFile: pending,
        status: InstallationStatus.ACTIVE,
      }),
    );

    const output = await service.handleHeartbeat({
      installationId: '11111111-1111-4111-8111-111111111111',
      credential: 'bon-credential',
      licenseGeneration: 5,
    });

    expect(output.revoked).toBe(false);
    expect(output.aiContract.status).toBe(InstallationAiStatus.ACTIVE);
    expect(output.aiContract.includedRequests).toBe(2000);
    expect(output.license).toBe(pending);

    const savedSecondCall = registryRepo.save.mock.calls[0][0] as InstallationRegistry;
    expect(savedSecondCall.pendingLicenseFile).toBeNull();
    expect(savedSecondCall.lastSeenAt).toBeInstanceOf(Date);
  });

  it('signale la révocation', async () => {
    await build(true);
    registryRepo.findOne.mockResolvedValue(
      registryRow({
        credentialHash: hash('cred'),
        status: InstallationStatus.REVOKED,
      }),
    );

    const output = await service.handleHeartbeat({
      installationId: '11111111-1111-4111-8111-111111111111',
      credential: 'cred',
    });

    expect(output.revoked).toBe(true);
  });

  it('marque TRUSTED une empreinte de build approuvée', async () => {
    await build(true);
    approvedFingerprints = 'empreinte-officielle';
    registryRepo.findOne.mockResolvedValue(
      registryRow({ credentialHash: hash('cred') }),
    );

    await service.handleHeartbeat({
      installationId: '11111111-1111-4111-8111-111111111111',
      credential: 'cred',
      appVersion: '1.0.0',
      buildFingerprint: 'empreinte-officielle',
    });

    const saved = registryRepo.save.mock.calls[0][0] as InstallationRegistry;
    expect(saved.buildStatus).toBe('TRUSTED');
    expect(saved.appVersion).toBe('1.0.0');
  });

  it('détecte une build modifiée (empreinte non approuvée)', async () => {
    await build(true);
    approvedFingerprints = 'empreinte-officielle';
    registryRepo.findOne.mockResolvedValue(
      registryRow({ credentialHash: hash('cred') }),
    );

    await service.handleHeartbeat({
      installationId: '11111111-1111-4111-8111-111111111111',
      credential: 'cred',
      appVersion: '1.0.0',
      buildFingerprint: 'empreinte-pirate',
    });

    const saved = registryRepo.save.mock.calls[0][0] as InstallationRegistry;
    expect(saved.buildStatus).toBe('MODIFIED');
    expect(anomalyRepo.save).toHaveBeenCalled();
    const anomaly = anomalyRepo.save.mock.calls[0][0] as {
      type: string;
    };
    expect(anomaly.type).toBe('BUILD_MODIFIED');
  });
});
