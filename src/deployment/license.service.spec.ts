// src/deployment/license.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { generateKeyPairSync, KeyObject } from 'crypto';
import { LicenseService } from './license.service';
import { LicenseVerifierService } from './license/license-verifier.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import { DeploymentService } from './deployment.service';
import { signPayload } from './license/license-crypto.util';
import { DeploymentLicense } from './entities/deployment-license.entity';
import { LicenseAuditLog } from './entities/license-audit-log.entity';
import {
  DeploymentMode,
  LicenseState,
} from './entities/deployment-profile.entity';

const KEY_ID = 'mediqora-test-2026-01';
const INSTALLATION_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_INSTALLATION_ID = '99999999-9999-4999-8999-999999999999';
const FINGERPRINT = 'fingerprint-serveur-1';

type Overrides = Partial<Record<string, unknown>>;

describe('LicenseService', () => {
  let service: LicenseService;
  let privateKey: KeyObject;
  let publicKeyBase64: string;
  let licenseRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let auditRepo: { create: jest.Mock; save: jest.Mock };
  let deploymentService: {
    getEffectiveProfile: jest.Mock;
    setMode: jest.Mock;
    setInstallationBinding: jest.Mock;
    bumpGenerationHwm: jest.Mock;
    updateLicenseState: jest.Mock;
    lockMode: jest.Mock;
  };
  let profile: Record<string, unknown>;
  let configValues: Record<string, string | undefined>;

  const basePayload = (overrides: Overrides = {}): Record<string, unknown> => ({
    license_id: 'LIC-0001',
    key_id: KEY_ID,
    license_type: 'ENTERPRISE_ON_PREMISE',
    edition: 'hospital',
    structure_public_id: '22222222-2222-4222-8222-222222222222',
    installation_id: INSTALLATION_ID,
    install_fingerprint: FINGERPRINT,
    deployment_mode: 'ON_PREMISE',
    issued_at: '2026-01-01T00:00:00.000Z',
    not_before: '2026-01-01T00:00:00.000Z',
    expires_at: '2026-12-31T00:00:00.000Z',
    grace_period_days: 30,
    license_generation: 2,
    features: { pharmacy: true },
    limits: {},
    ai_entitlement: { enabled: true, includedRequests: 2000 },
    ...overrides,
  });

  const envelope = (overrides: Overrides = {}) => {
    const payloadRaw = JSON.stringify(basePayload(overrides));
    return {
      keyId: KEY_ID,
      payloadRaw,
      signature: signPayload(payloadRaw, privateKey),
    };
  };

  const armored = (env: Record<string, unknown>): string =>
    `-----BEGIN MEDIQORA LICENSE-----\n${Buffer.from(
      JSON.stringify(env),
    ).toString('base64')}\n-----END MEDIQORA LICENSE-----`;

  const storedLicense = (overrides: Overrides = {}) => {
    const env = envelope(overrides);
    const payload = JSON.parse(env.payloadRaw) as Record<string, unknown>;
    return {
      id: 1,
      licenseId: payload.license_id,
      keyId: KEY_ID,
      licenseType: payload.license_type,
      edition: payload.edition,
      structurePublicId: payload.structure_public_id,
      installationId: payload.installation_id,
      installFingerprint: payload.install_fingerprint,
      deploymentMode: payload.deployment_mode,
      issuedAt: new Date(payload.issued_at as string),
      notBefore: new Date(payload.not_before as string),
      expiresAt: new Date(payload.expires_at as string),
      gracePeriodDays: payload.grace_period_days,
      licenseGeneration: payload.license_generation,
      features: payload.features,
      limits: payload.limits,
      aiEntitlement: payload.ai_entitlement,
      payloadRaw: env.payloadRaw,
      signature: env.signature,
      status: 'ACTIVE',
      activatedAt: new Date('2026-01-01T00:00:00.000Z'),
      lastValidatedAt: null,
    };
  };

  const expectRejectionCode = async (
    promise: Promise<unknown>,
    code: string,
  ): Promise<void> => {
    let caught: unknown = null;
    try {
      await promise;
    } catch (error) {
      caught = error;
    }
    expect(caught).not.toBeNull();
    const response =
      (caught as { getResponse?: () => any }).getResponse?.() ??
      (caught as { response?: any }).response;
    expect(response?.code).toBe(code);
  };

  beforeEach(async () => {
    const pair = generateKeyPairSync('ed25519');
    privateKey = pair.privateKey;
    publicKeyBase64 = pair.publicKey
      .export({ format: 'der', type: 'spki' })
      .toString('base64');

    configValues = {
      MEDIQORA_LICENSE_PUBLIC_KEYS: JSON.stringify({
        [KEY_ID]: publicKeyBase64,
      }),
      MEDIQORA_INSTANCE_SALT: 'test-salt',
    };

    licenseRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    auditRepo = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };

    profile = {
      deploymentMode: DeploymentMode.ON_PREMISE,
      licenseState: LicenseState.VALID,
      installationId: INSTALLATION_ID,
      installFingerprint: FINGERPRINT,
      structurePublicId: null,
      licenseGenerationHwm: 1,
    };

    deploymentService = {
      getEffectiveProfile: jest.fn(async () => profile),
      setMode: jest.fn(async () => profile),
      setInstallationBinding: jest.fn(async () => undefined),
      bumpGenerationHwm: jest.fn(async () => undefined),
      updateLicenseState: jest.fn(async () => undefined),
      lockMode: jest.fn(async () => undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseService,
        LicenseVerifierService,
        InstallFingerprintService,
        { provide: DeploymentService, useValue: deploymentService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => configValues[key]) },
        },
        {
          provide: getRepositoryToken(DeploymentLicense),
          useValue: licenseRepo,
        },
        {
          provide: getRepositoryToken(LicenseAuditLog),
          useValue: auditRepo,
        },
      ],
    }).compile();

    service = module.get<LicenseService>(LicenseService);
  });

  it('active une licence valide (JSON brut)', async () => {
    const result = await service.activate(JSON.stringify(envelope()));

    expect(result.state).toBe(LicenseState.VALID);
    expect(result.license.licenseId).toBe('LIC-0001');
    expect(licenseRepo.save).toHaveBeenCalledTimes(1);
    expect(deploymentService.lockMode).toHaveBeenCalled();
    expect(deploymentService.bumpGenerationHwm).toHaveBeenCalledWith(2);
  });

  it('active une licence au format .lic blindé (base64)', async () => {
    const result = await service.activate(armored(envelope()));

    expect(result.state).toBe(LicenseState.VALID);
    expect(licenseRepo.save).toHaveBeenCalledTimes(1);
  });

  it('refuse une licence liée à une autre installation', async () => {
    profile.installationId = OTHER_INSTALLATION_ID;

    await expectRejectionCode(
      service.activate(JSON.stringify(envelope())),
      'INSTALLATION_MISMATCH',
    );
    expect(licenseRepo.save).not.toHaveBeenCalled();
  });

  it('refuse un rollback de génération', async () => {
    profile.licenseGenerationHwm = 5;

    await expectRejectionCode(
      service.activate(JSON.stringify(envelope())),
      'GENERATION_ROLLBACK',
    );
    expect(licenseRepo.save).not.toHaveBeenCalled();
  });

  it('refuse une signature invalide', async () => {
    const env = envelope();
    await expectRejectionCode(
      service.activate(
        JSON.stringify({ ...env, signature: Buffer.alloc(64, 1).toString('base64') }),
      ),
      'SIGNATURE_INVALID',
    );
  });

  it('évalue GRACE dans la période de grâce', async () => {
    licenseRepo.findOne.mockResolvedValue(storedLicense());

    const result = await service.evaluate(
      new Date('2027-01-15T00:00:00.000Z'),
    );

    expect(result.state).toBe(LicenseState.GRACE);
  });

  it('évalue READ_ONLY au-delà de la période de grâce', async () => {
    licenseRepo.findOne.mockResolvedValue(storedLicense());

    const result = await service.evaluate(
      new Date('2027-03-01T00:00:00.000Z'),
    );

    expect(result.state).toBe(LicenseState.READ_ONLY);
  });

  it('ignore une altération de colonne SQL : seul le payload signé fait foi', async () => {
    const tampered = storedLicense();
    tampered.expiresAt = new Date('2099-12-31T00:00:00.000Z');

    licenseRepo.findOne.mockResolvedValue(tampered);

    // La colonne SQL prétend 2099, mais le payload signé expire le 2026-12-31 (+30j).
    const result = await service.evaluate(
      new Date('2027-03-01T00:00:00.000Z'),
    );
    expect(result.state).toBe(LicenseState.READ_ONLY);

    const entitlements = await service.getEffectiveEntitlements(
      new Date('2026-09-17T00:00:00.000Z'),
    );
    expect(entitlements.expiresAt?.toISOString()).toBe(
      '2026-12-31T00:00:00.000Z',
    );
  });

  it('rejette un fichier de licence vide ou illisible', () => {
    expect(() => service.parseLicenseFile('')).toThrow();
    expect(() => service.parseLicenseFile('pas-du-json')).toThrow();
    expect(() =>
      service.parseLicenseFile(JSON.stringify({ signature: 'x' })),
    ).toThrow();
  });

  it('marque READ_ONLY si la licence est révoquée', async () => {
    const revoked = storedLicense();
    revoked.status = 'REVOKED';
    licenseRepo.findOne.mockResolvedValue(revoked);

    const result = await service.evaluate(
      new Date('2026-09-17T00:00:00.000Z'),
    );

    expect(result.state).toBe(LicenseState.READ_ONLY);
  });

  it('passe en READ_ONLY au-delà de la fenêtre hors ligne', async () => {
    configValues.MEDIQORA_LICENSE_SERVER_URL = 'https://license.mediqora.test';
    profile.lastSeenTimestamp = new Date('2025-01-01T00:00:00.000Z');
    licenseRepo.findOne.mockResolvedValue(storedLicense());

    const result = await service.evaluate(
      new Date('2026-09-17T00:00:00.000Z'),
    );

    expect(result.state).toBe(LicenseState.READ_ONLY);
    expect(result.reason).toContain('synchronisation');
  });

  it('renseigne une empreinte locale à l’activation si absente', async () => {
    profile.installFingerprint = null;

    await service.activate(
      JSON.stringify(envelope({ install_fingerprint: null })),
    );

    const binding = deploymentService.setInstallationBinding.mock.calls[0][0];
    expect(binding.installFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });
});
