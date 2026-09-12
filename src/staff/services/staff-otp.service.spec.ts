import { BadRequestException } from '@nestjs/common';
import { StaffOtpService } from './staff-otp.service';
import { RateLimitingService } from './rate-limiting.service';

class FakeCache {
  private store = new Map<string, { value: unknown; expiresAt: number }>();

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  async set(key: string, value: unknown, ttlMs?: number): Promise<unknown> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + (ttlMs ?? 0),
    });
    return value;
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

describe('StaffOtpService', () => {
  let service: StaffOtpService;
  let rateLimiter: { checkAndIncrement: jest.Mock };

  beforeEach(() => {
    rateLimiter = { checkAndIncrement: jest.fn().mockResolvedValue(true) };
    service = new StaffOtpService(
      new FakeCache() as any,
      rateLimiter as unknown as RateLimitingService,
    );
  });

  it('émet un code à 6 chiffres et le valide une seule fois', async () => {
    const { code } = await service.issue('+243976543210', 'ACTIVATION');
    expect(code).toMatch(/^\d{6}$/);

    await expect(
      service.verify('+243976543210', 'ACTIVATION', code),
    ).resolves.toBeUndefined();

    // Usage unique: le second essai échoue
    await expect(
      service.verify('+243976543210', 'ACTIVATION', code),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un code incorrect', async () => {
    await service.issue('+243976543210', 'ATTACH');
    await expect(
      service.verify('+243976543210', 'ATTACH', '000000'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un code inexistant', async () => {
    await expect(
      service.verify('+243900000000', 'RESET', '123456'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('applique le throttle ciblé à l’émission et à la vérification', async () => {
    const { code } = await service.issue('+243976543210', 'ACTIVATION');
    expect(rateLimiter.checkAndIncrement).toHaveBeenCalledWith(
      'otp-target',
      '+243976543210',
    );

    await service.verify('+243976543210', 'ACTIVATION', code);
    expect(rateLimiter.checkAndIncrement).toHaveBeenCalledWith(
      'otp-verify-target',
      '+243976543210',
    );
  });
});
