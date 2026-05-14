import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { EncryptionContext, EncryptionService } from './encryption.service';

describe('EncryptionService', () => {
  let service: EncryptionService;

  const config: Record<string, any> = {
    NODE_ENV: 'test',
    ENCRYPTION_KEY: 'test-key-32-chars-long-for-aes-and-rotation-ready',
    ENCRYPTION_SALT: 'test-salt-32-chars-long-for-kdf-rotation-ready',
    ENCRYPTION_KEY_VERSION: 'test-v2',
    ENCRYPTION_PREVIOUS_KEYS_JSON: JSON.stringify({
      'legacy-v1': 'legacy-key-32-chars-long-for-aes-compatibility',
    }),
  };

  const getConfigValue = (key: string, defaultValue?: any) => {
    return config[key] ?? defaultValue;
  };

  const buildContext = (
    overrides: Partial<EncryptionContext> = {},
  ): EncryptionContext => ({
    tenantId: 'tenant-42',
    entityName: 'Consultation',
    fieldName: 'motifEtPlaintes',
    purpose: 'consultation-phi',
    additionalAuthenticatedData: {
      createdByMembershipId: 'membership-1',
    },
    ...overrides,
  });

  const createLegacyCiphertext = (plaintext: string): string => {
    const key = crypto.scryptSync(
      config.ENCRYPTION_KEY,
      config.ENCRYPTION_SALT,
      32,
    );
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${encrypted}:${tag.toString('hex')}`;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EncryptionService,
        {
          provide: ConfigService,
          useValue: {
            get: getConfigValue,
          },
        },
      ],
    }).compile();

    service = module.get<EncryptionService>(EncryptionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('encrypt and decrypt', () => {
    it('should encrypt and decrypt data successfully with a tenant context', () => {
      const testData = 'Observation clinique très sensible';
      const context = buildContext();

      const encrypted = service.encrypt(testData, context);
      expect(encrypted).not.toBe(testData);
      expect(typeof encrypted).toBe('string');
      expect(service.isEncrypted(encrypted)).toBe(true);

      const decrypted = service.decrypt(encrypted, context);
      expect(decrypted).toBe(testData);
    });

    it('should generate different encrypted values for same input', () => {
      const testData = 'test data';
      const context = buildContext();

      const encrypted1 = service.encrypt(testData, context);
      const encrypted2 = service.encrypt(testData, context);

      expect(encrypted1).not.toBe(encrypted2);
      expect(service.decrypt(encrypted1, context)).toBe(testData);
      expect(service.decrypt(encrypted2, context)).toBe(testData);
    });

    it('should reject decryption when tenant context mismatches', () => {
      const encrypted = service.encrypt('PHI critique', buildContext());

      expect(() =>
        service.decrypt(encrypted, buildContext({ tenantId: 'other-tenant' })),
      ).toThrow('Decryption failed');
    });

    it('should allow decrypting envelopes when newer context adds keys absent at encryption time', () => {
      const encrypted = service.encrypt(
        'PHI critique',
        buildContext({
          subjectId: undefined,
          additionalAuthenticatedData: {
            createdByMembershipId: 'membership-1',
          },
        }),
      );

      expect(
        service.decrypt(
          encrypted,
          buildContext({
            subjectId: 12,
            additionalAuthenticatedData: {
              createdByMembershipId: 'membership-1',
            },
          }),
        ),
      ).toBe('PHI critique');
    });

    it('should allow decrypting payloads encrypted with deprecated mutable metadata', () => {
      const encrypted = service.encrypt(
        'PHI critique',
        buildContext({
          additionalAuthenticatedData: {
            createdByMembershipId: 'membership-1',
            status: 'REGISTERED',
            departmentId: null,
          },
        }),
      );

      expect(
        service.decrypt(
          encrypted,
          buildContext({
            additionalAuthenticatedData: {
              createdByMembershipId: 'membership-1',
            },
          }),
        ),
      ).toBe('PHI critique');
    });

    it('should decrypt legacy ciphertext for backward compatibility', () => {
      const legacyCiphertext = createLegacyCiphertext('legacy-payload');
      expect(service.decrypt(legacyCiphertext)).toBe('legacy-payload');
      expect(service.needsRotation(legacyCiphertext)).toBe(true);
    });

    it('should rotate legacy ciphertext to the active envelope format', () => {
      const legacyCiphertext = createLegacyCiphertext('rotate-me');
      const rotated = service.rotateCiphertext(
        legacyCiphertext,
        buildContext(),
      );

      expect(rotated).not.toBe(legacyCiphertext);
      expect(service.isVersion2Envelope(rotated)).toBe(true);
      expect(service.decrypt(rotated, buildContext())).toBe('rotate-me');
      expect(service.needsRotation(rotated)).toBe(false);
    });

    it('should encrypt and decrypt JSON payloads', () => {
      const payload = {
        diagnostics: ['pneumonie'],
        justification: 'urgence vitale',
      };

      const encrypted = service.encryptJson(
        payload,
        buildContext({
          entityName: 'AuditLog',
          fieldName: 'metadata',
          purpose: 'audit-sensitive-payload',
        }),
      );

      expect(typeof encrypted).toBe('string');
      expect(service.isEncrypted(encrypted)).toBe(true);

      const decrypted = service.decryptJson<typeof payload>(
        encrypted,
        buildContext({
          entityName: 'AuditLog',
          fieldName: 'metadata',
          purpose: 'audit-sensitive-payload',
        }),
      );

      expect(decrypted).toEqual(payload);
    });
  });

  describe('fallbacks and error handling', () => {
    it('should handle empty strings', () => {
      const testData = '';

      const encrypted = service.encrypt(testData);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(testData);
    });

    it('should keep plaintext unchanged with decryptIfNeeded', () => {
      expect(service.decryptIfNeeded('plain-text')).toBe('plain-text');
      expect(service.decryptFromStorage({ plain: true })).toEqual({
        plain: true,
      });
    });

    it('should handle null and undefined input gracefully', () => {
      expect(service.encrypt(null)).toBe(null);
      expect(service.encrypt(undefined)).toBe(undefined);
      expect(service.encrypt('   ')).toBe('   ');
    });

    it('should throw on invalid encrypted payload format', () => {
      expect(() => service.decrypt('invalid-data')).toThrow(
        'Decryption failed',
      );
    });
  });
});
