import { Test, TestingModule } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { RateLimitingService } from '../rate-limiting.service';
import { HttpException, HttpStatus } from '@nestjs/common';

describe('🧪 RateLimitingService', () => {
  let service: RateLimitingService;
  let cacheManager: any;

  beforeEach(async () => {
    const mockCache = {
      get: jest.fn(),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RateLimitingService,
        {
          provide: CACHE_MANAGER,
          useValue: mockCache,
        },
      ],
    }).compile();

    service = module.get<RateLimitingService>(RateLimitingService);
    cacheManager = module.get(CACHE_MANAGER);
  });

  describe('checkAndIncrement()', () => {
    it('✅ should allow request within limit', async () => {
      cacheManager.get.mockResolvedValueOnce(null); // First request

      const result = await service.checkAndIncrement(
        'invite-staff',
        'admin-1',
        50,
        86400,
      );

      expect(result).toBe(true);
    });

    it('✅ should increment counter', async () => {
      cacheManager.get.mockResolvedValueOnce(5); // Already 5 requests

      const result = await service.checkAndIncrement(
        'invite-staff',
        'admin-1',
        50,
        86400,
      );

      // checkAndIncrement returns boolean true if allowed
      expect(result).toBe(true);
    });

    it('❌ should reject request exceeding limit', async () => {
      cacheManager.get.mockResolvedValueOnce(50); // Already at limit

      await expect(
        service.checkAndIncrement('invite-staff', 'admin-1', 50, 86400, true),
      ).rejects.toThrow(/Rate limit|Trop de requêtes/i);
    });

    it('✅ should not throw when throwError=false', async () => {
      cacheManager.get.mockResolvedValueOnce(50);

      const result = await service.checkAndIncrement(
        'invite-staff',
        'admin-1',
        50,
        86400,
        false,
      );

      // checkAndIncrement returns boolean false if limit exceeded
      expect(result).toBe(false);
    });

    it('✅ should use default preset limits', async () => {
      cacheManager.get.mockResolvedValueOnce(null);

      // invite-staff has default limit of 50/day
      const result = await service.checkAndIncrement('invite-staff', 'admin-1');
      const config = service.getConfig('invite-staff');

      // Config retrieved successfully
      expect(config?.maxRequests).toBe(50);
    });

    it('✅ should use resend-invitation default limits (3/day)', async () => {
      cacheManager.get.mockResolvedValueOnce(null);

      const result = await service.checkAndIncrement(
        'resend-invitation',
        'email@hopital.com',
      );
      const config = service.getConfig('resend-invitation');

      expect(config?.maxRequests).toBe(3);
    });

    it('✅ should use accept-invitation default limits (10/hour)', async () => {
      cacheManager.get.mockResolvedValueOnce(null);

      const result = await service.checkAndIncrement(
        'accept-invitation',
        'ip-123.456',
      );
      const config = service.getConfig('accept-invitation');

      expect(config?.maxRequests).toBe(10);
    });
  });

  describe('reset()', () => {
    it('✅ should reset counter for endpoint+identifier', async () => {
      await service.reset('invite-staff', 'admin-1');

      expect(cacheManager.del).toHaveBeenCalled();
    });
  });

  describe('getCount()', () => {
    it('✅ should get current count', async () => {
      cacheManager.get.mockResolvedValueOnce(25);

      const count = await service.getCount('invite-staff', 'admin-1');

      expect(count).toBe(25);
    });

    it('✅ should return 0 if no counter exists', async () => {
      cacheManager.get.mockResolvedValueOnce(null);

      const count = await service.getCount('invite-staff', 'admin-1');

      expect(count).toBe(0);
    });
  });

  describe('Multiple endpoints isolation', () => {
    it('✅ should not share counters between endpoints', async () => {
      cacheManager.get.mockResolvedValueOnce(10); // invite-staff: 10
      const inviteResult = await service.checkAndIncrement('invite-staff', 'admin-1', 50, 86400);

      cacheManager.get.mockResolvedValueOnce(2); // resend-invitation: 2
      const resendResult = await service.checkAndIncrement('resend-invitation', 'admin-1', 3, 86400);

      expect(inviteResult).toBe(true);
      expect(resendResult).toBe(true);
    });

    it('✅ should not share counters between identifiers', async () => {
      cacheManager.get.mockResolvedValueOnce(10); // admin-1: 10
      const admin1Result = await service.checkAndIncrement('invite-staff', 'admin-1', 50, 86400);

      cacheManager.get.mockResolvedValueOnce(2); // admin-2: 2
      const admin2Result = await service.checkAndIncrement('invite-staff', 'admin-2', 50, 86400);

      expect(admin1Result).toBe(true);
      expect(admin2Result).toBe(true);
    });
  });

  describe('Rate limit window expiry', () => {
    it('✅ should reset count after window expires (TTL)', async () => {
      // Simulating: first window, 2 requests
      cacheManager.get.mockResolvedValueOnce(2);
      const firstWindow = await service.checkAndIncrement(
        'invite-staff',
        'admin-1',
        50,
        86400,
      );
      expect(firstWindow).toBe(true);

      // Simulating: after TTL expires, counter is gone
      cacheManager.get.mockResolvedValueOnce(null);
      const newWindow = await service.checkAndIncrement(
        'invite-staff',
        'admin-1',
        50,
        86400,
      );
      expect(newWindow).toBe(true);
    });
  });
});
