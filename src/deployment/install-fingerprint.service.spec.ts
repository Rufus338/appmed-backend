// src/deployment/install-fingerprint.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { InstallFingerprintService } from './install-fingerprint.service';

describe('InstallFingerprintService', () => {
  const build = async (env: Record<string, string | undefined>) => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InstallFingerprintService,
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => env[key]) },
        },
      ],
    }).compile();
    return module.get<InstallFingerprintService>(InstallFingerprintService);
  };

  it('respecte MEDIQORA_INSTALLATION_FINGERPRINT', async () => {
    const service = await build({
      MEDIQORA_INSTALLATION_FINGERPRINT: 'fp-explicit-mediqora',
    });

    expect(service.computeFingerprint()).toBe('fp-explicit-mediqora');
  });

  it('produit un hash SHA-256 stable (64 hexadécimaux)', async () => {
    const service = await build({ MEDIQORA_INSTANCE_SALT: 'salt-test' });

    const first = service.computeFingerprint();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(service.computeFingerprint()).toBe(first);
  });
});
