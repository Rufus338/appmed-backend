// src/deployment/deployment.integration.spec.ts
// Intégration licence signée -> évaluation -> entitlements (ON_PREMISE).
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { generateKeyPairSync, KeyObject } from 'crypto';
import { EntitlementService } from './entitlement/entitlement.service';
import { CLOUD_ENTITLEMENT_PROVIDER } from './entitlement/cloud-entitlement.provider';
import { EntitlementModule } from './entitlement/entitlement.types';
import { LicenseService } from './license.service';
import { LicenseVerifierService } from './license/license-verifier.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import { DeploymentService } from './deployment.service';
import { signPayload } from './license/license-crypto.util';
import { DeploymentLicense } from './entities/deployment-license.entity';
import { LicenseAuditLog } from './entities/license-audit-log.entity';
import {
  AiServiceContract,
  AiServiceContractStatus,
} from './entities/ai-service-contract.entity';
import {
  DeploymentMode,
  LicenseState,
} from './entities/deployment-profile.entity';

const KEY_ID = 'mediqora-int-2026-01';
const INSTALLATION_ID = '33333333-3333-4333-8333-333333333333';
const FINGERPRINT = 'fp-integration';

type Overrides = Partial<Record<string, unknown>>;

describe('Deployment integration (ON_PREMISE)', () => {
  let entitlementService: EntitlementService;
  let licenseRepo: { findOne: jest.Mock };
  let aiContractRepo: { findOne: jest.Mock };
  let privateKey: KeyObject;
  const profile = {
    deploymentMode: DeploymentMode.ON_PREMISE,
    licenseState: LicenseState.VALID,
    installationId: INSTALLATION_ID,
    installFingerprint: FINGERPRINT,
    structurePublicId: null,
    licenseGenerationHwm: 1,
  };

  const payload = (overrides: Overrides = {}): Record<string, unknown> => ({
    license_id: 'LIC-INT-1',
    key_id: KEY_ID,
    license_type: 'ENTERPRISE_ON_PREMISE',
    edition: 'hospital',
    structure_public_id: null,
    installation_id: INSTALLATION_ID,
    install_fingerprint: FINGERPRINT,
    deployment_mode: 'ON_PREMISE',
    issued_at: '2026-01-01T00:00:00.000Z',
    not_before: '2026-01-01T00:00:00.000Z',
    expires_at: '2026-12-31T00:00:00.000Z',
    grace_period_days: 30,
    license_generation: 2,
    features: { pharmacy: true, schedule: true },
    limits: {},
    ai_entitlement: { enabled: true, includedRequests: 2000 },
    ...overrides,
  });

  const stored = (overrides: Overrides = {}) => {
    const payloadRaw = JSON.stringify(payload(overrides));
    const parsed = JSON.parse(payloadRaw) as Record<string, unknown>;
    return {
      id: 1,
      licenseId: parsed.license_id,
      keyId: KEY_ID,
      licenseType: parsed.license_type,
      edition: parsed.edition,
      structurePublicId: parsed.structure_public_id,
      installationId: parsed.installation_id,
      installFingerprint: parsed.install_fingerprint,
      deploymentMode: parsed.deployment_mode,
      issuedAt: new Date(parsed.issued_at as string),
      notBefore: new Date(parsed.not_before as string),
      expiresAt: new Date(parsed.expires_at as string),
      gracePeriodDays: parsed.grace_period_days,
      licenseGeneration: parsed.license_generation,
      features: parsed.features,
      limits: parsed.limits,
      aiEntitlement: parsed.ai_entitlement,
      payloadRaw,
      signature: signPayload(payloadRaw, privateKey),
      status: 'ACTIVE',
      activatedAt: new Date('2026-01-01T00:00:00.000Z'),
      lastValidatedAt: null,
    };
  };

  beforeEach(async () => {
    const pair = generateKeyPairSync('ed25519');
    privateKey = pair.privateKey;
    const publicKeyBase64 = pair.publicKey
      .export({ format: 'der', type: 'spki' })
      .toString('base64');

    licenseRepo = { findOne: jest.fn().mockResolvedValue(stored()) };
    aiContractRepo = { findOne: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EntitlementService,
        LicenseService,
        LicenseVerifierService,
        InstallFingerprintService,
        {
          provide: DeploymentService,
          useValue: {
            getMode: jest.fn(async () => DeploymentMode.ON_PREMISE),
            isOnPremise: jest.fn(async () => true),
            getEffectiveProfile: jest.fn(async () => profile),
            updateLicenseState: jest.fn(async () => undefined),
          },
        },
        {
          provide: CLOUD_ENTITLEMENT_PROVIDER,
          useValue: {
            getFeatures: jest.fn(),
            getLimits: jest.fn(),
            getAiAllowance: jest.fn(),
            isWriteAllowed: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'MEDIQORA_LICENSE_PUBLIC_KEYS'
                ? JSON.stringify({ [KEY_ID]: publicKeyBase64 })
                : undefined,
            ),
          },
        },
        {
          provide: getRepositoryToken(DeploymentLicense),
          useValue: licenseRepo,
        },
        {
          provide: getRepositoryToken(LicenseAuditLog),
          useValue: { create: jest.fn((v) => v), save: jest.fn(async (v) => v) },
        },
        {
          provide: getRepositoryToken(AiServiceContract),
          useValue: aiContractRepo,
        },
      ],
    }).compile();

    entitlementService =
      module.get<EntitlementService>(EntitlementService);
  });

  it('licence valide + contrat IA actif: clinique OK et IA active', async () => {
    aiContractRepo.findOne.mockResolvedValue({
      installationId: INSTALLATION_ID,
      status: AiServiceContractStatus.ACTIVE,
      expiresAt: null,
      includedRequests: 2000,
      overageAllowed: false,
      monthlyBudgetUsd: 300,
    });

    const snapshot = await entitlementService.getSnapshot(1);

    expect(snapshot.source).toBe('ON_PREMISE');
    expect(snapshot.licenseState).toBe(LicenseState.VALID);
    expect(snapshot.writeAllowed).toBe(true);
    expect(snapshot.limits[EntitlementModule.STAFF]).toBe(-1);
    expect(snapshot.features.pharmacy).toBe(true);
    expect(snapshot.ai.enabled).toBe(true);
    expect(snapshot.ai.source).toBe('AI_CONTRACT');
  });

  it('licence expirée au-delà de la grâce: READ_ONLY', async () => {
    licenseRepo.findOne.mockResolvedValue(
      stored({ expires_at: '2026-01-31T00:00:00.000Z', grace_period_days: 30 }),
    );

    const snapshot = await entitlementService.getSnapshot(1);

    expect(snapshot.licenseState).toBe(LicenseState.READ_ONLY);
    expect(snapshot.writeAllowed).toBe(false);
  });

  it('contrat IA SUSPENDED: clinique OK, IA coupée', async () => {
    aiContractRepo.findOne.mockResolvedValue({
      installationId: INSTALLATION_ID,
      status: AiServiceContractStatus.SUSPENDED,
      expiresAt: null,
      includedRequests: 2000,
      overageAllowed: false,
      monthlyBudgetUsd: 300,
    });

    const snapshot = await entitlementService.getSnapshot(1);

    expect(snapshot.writeAllowed).toBe(true);
    expect(snapshot.ai.enabled).toBe(false);
    expect(snapshot.ai.source).toBe('AI_CONTRACT');
  });

  it('licence altérée en base: signature invalide => READ_ONLY', async () => {
    const tampered = stored();
    tampered.payloadRaw = tampered.payloadRaw.replace(
      '2026-12-31',
      '2099-12-31',
    );

    licenseRepo.findOne.mockResolvedValue(tampered);

    const snapshot = await entitlementService.getSnapshot(1);

    expect(snapshot.licenseState).toBe(LicenseState.READ_ONLY);
    expect(snapshot.writeAllowed).toBe(false);
  });
});
