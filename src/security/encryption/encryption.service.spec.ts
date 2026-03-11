import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EncryptionService } from './encryption.service';

describe('EncryptionService', () => {
  let service: EncryptionService;

  beforeEach(async () => {
    const config: { [key: string]: any } = {
      ENCRYPTION_KEY: 'test-key-32-chars-long-for-aes',
      ENCRYPTION_ALGORITHM: 'aes-256-gcm',
    };

    const getConfigValue = (key: string, defaultValue: any) => {
      return config[key] || defaultValue;
    };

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
    it('should encrypt and decrypt data successfully', () => {
      const testData = 'Hello, World!';

      const encrypted = service.encrypt(testData);
      expect(encrypted).not.toBe(testData);
      expect(typeof encrypted).toBe('string');

      const decrypted = service.decrypt(encrypted);
      expect(decrypted).toBe(testData);
    });

    it('should handle empty strings', () => {
      const testData = '';

      const encrypted = service.encrypt(testData);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(testData);
    });

    it('should generate different encrypted values for same input', () => {
      const testData = 'test data';

      const encrypted1 = service.encrypt(testData);
      const encrypted2 = service.encrypt(testData);

      expect(encrypted1).not.toBe(encrypted2);

      // But both should decrypt to the same value
      expect(service.decrypt(encrypted1)).toBe(testData);
      expect(service.decrypt(encrypted2)).toBe(testData);
    });
  });

  describe('error handling', () => {
    it('should handle invalid encrypted data', () => {
      expect(() => service.decrypt('invalid-data')).toThrow();
    });

    it('should handle null/undefined input gracefully', () => {
      // The service returns the input value for null/undefined without throwing
      expect(service.encrypt(null as any)).toBe(null);
      expect(service.encrypt(undefined as any)).toBe(undefined);

      // Same for empty strings
      expect(service.encrypt('')).toBe('');
      expect(service.encrypt('   ')).toBe('   '); // Whitespace-only string
    });
  });
});
