// src/deployment/license/license-verifier.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { generateKeyPairSync, KeyObject } from 'crypto';
import { signPayload } from './license-crypto.util';
import { LicenseVerifierService } from './license-verifier.service';
import { LicenseVerificationStatus } from './license.types';

const KEY_ID = 'mediqora-test-2026-01';
const INSTALLATION_ID = '11111111-1111-4111-8111-111111111111';
const FINGERPRINT = 'fingerprint-abc';
const NOW = new Date('2026-09-16T00:00:00.000Z');

type PayloadOverrides = Partial<Record<string, unknown>>;

describe('LicenseVerifierService', () => {
  let service: LicenseVerifierService;
  let privateKey: KeyObject;
  let publicKeyBase64: string;

  const basePayload = (
    overrides: PayloadOverrides = {},
  ): Record<string, unknown> => ({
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
    limits: { staff: -1 },
    ai_entitlement: { enabled: true, includedRequests: 2000 },
    ...overrides,
  });

  const signed = (overrides: PayloadOverrides = {}) => {
    const payloadRaw = JSON.stringify(basePayload(overrides));
    const parsed = JSON.parse(payloadRaw) as { key_id: string };
    return {
      payloadRaw,
      input: {
        keyId: parsed.key_id,
        payloadRaw,
        signature: signPayload(payloadRaw, privateKey),
      },
    };
  };

  beforeEach(async () => {
    const pair = generateKeyPairSync('ed25519');
    privateKey = pair.privateKey;
    publicKeyBase64 = pair.publicKey
      .export({ format: 'der', type: 'spki' })
      .toString('base64');

    const configMock = {
      get: jest.fn((key: string): string | undefined => {
        if (key === 'MEDIQORA_LICENSE_PUBLIC_KEYS') {
          return JSON.stringify({ [KEY_ID]: publicKeyBase64 });
        }
        return undefined;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LicenseVerifierService,
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    service = module.get<LicenseVerifierService>(LicenseVerifierService);
  });

  it('devrait être défini', () => {
    expect(service).toBeDefined();
    expect(service.isConfigured()).toBe(true);
  });

  it('retourne VALID pour une licence correctement signée', () => {
    const result = service.verify(signed().input, { now: NOW });

    expect(result.valid).toBe(true);
    expect(result.status).toBe(LicenseVerificationStatus.VALID);
    expect(result.payload?.license_id).toBe('LIC-0001');
  });

  it('retourne SIGNATURE_INVALID si la signature est altérée', () => {
    const { input } = signed();
    const tampered = Buffer.from(input.signature, 'base64');
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;

    const result = service.verify(
      { ...input, signature: tampered.toString('base64') },
      { now: NOW },
    );

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.SIGNATURE_INVALID);
  });

  it('retourne SIGNATURE_INVALID si le payload est modifié après signature', () => {
    const { input, payloadRaw } = signed();
    const modifiedRaw = payloadRaw.replace('2026-12-31', '2099-12-31');

    const result = service.verify(
      { ...input, payloadRaw: modifiedRaw },
      { now: NOW },
    );

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.SIGNATURE_INVALID);
  });

  it('retourne IN_GRACE dans la période de grâce', () => {
    const result = service.verify(signed().input, {
      now: new Date('2027-01-15T00:00:00.000Z'),
    });

    expect(result.valid).toBe(true);
    expect(result.status).toBe(LicenseVerificationStatus.IN_GRACE);
  });

  it('retourne EXPIRED au-delà de la période de grâce', () => {
    const result = service.verify(signed().input, {
      now: new Date('2027-03-01T00:00:00.000Z'),
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.EXPIRED);
  });

  it('retourne NOT_YET_VALID avant not_before', () => {
    const { input } = signed({ not_before: '2026-10-01T00:00:00.000Z' });

    const result = service.verify(input, { now: NOW });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.NOT_YET_VALID);
  });

  it("retourne INSTALLATION_MISMATCH pour une autre installation_id", () => {
    const result = service.verify(signed().input, {
      now: NOW,
      installationId: '99999999-9999-4999-8999-999999999999',
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(
      LicenseVerificationStatus.INSTALLATION_MISMATCH,
    );
  });

  it("retourne FINGERPRINT_MISMATCH pour une autre empreinte", () => {
    const result = service.verify(signed().input, {
      now: NOW,
      installFingerprint: 'fingerprint-autre-serveur',
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.FINGERPRINT_MISMATCH);
  });

  it("ignore l'empreinte lorsque le payload n'en contient pas", () => {
    const { input } = signed({ install_fingerprint: null });

    const result = service.verify(input, {
      now: NOW,
      installFingerprint: 'fingerprint-autre-serveur',
    });

    expect(result.valid).toBe(true);
    expect(result.status).toBe(LicenseVerificationStatus.VALID);
  });

  it('retourne GENERATION_ROLLBACK si la génération est inférieure au HWM', () => {
    const result = service.verify(signed().input, {
      now: NOW,
      currentGenerationHwm: 3,
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.GENERATION_ROLLBACK);
  });

  it('retourne UNKNOWN_KEY pour un key_id inconnu', () => {
    const { input } = signed({ key_id: 'cle-inconnue' });

    const result = service.verify(input, { now: NOW });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.UNKNOWN_KEY);
  });

  it('retourne MALFORMED_PAYLOAD pour un payload JSON invalide', () => {
    const result = service.verify(
      { keyId: KEY_ID, payloadRaw: '{ceci-n-est-pas-du-json', signature: 'x' },
      { now: NOW },
    );

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.MALFORMED_PAYLOAD);
  });

  it('retourne MALFORMED_PAYLOAD si le key_id de l’enveloppe diffère du payload', () => {
    const { input } = signed();

    const result = service.verify({ ...input, keyId: 'autre-cle' }, {
      now: NOW,
    });

    expect(result.valid).toBe(false);
    expect(result.status).toBe(LicenseVerificationStatus.MALFORMED_PAYLOAD);
  });
});
