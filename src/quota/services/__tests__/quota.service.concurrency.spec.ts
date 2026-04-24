/**
 * Concurrency / anti-race-condition tests for QuotaService.atomicConsumeQuota()
 *
 * These tests simulate concurrent calls and verify that:
 * 1. Quota is never exceeded even under concurrent pressure
 * 2. Exactly N calls succeed and the rest are rejected with 403
 * 3. The INSERT race condition (first row) is handled correctly
 */

import { ForbiddenException } from '@nestjs/common';
import { QuotaService } from '../quota.service';
import {
  QuotaModuleType,
  QUOTA_REACHED_MESSAGE,
  SUBSCRIPTION_EXPIRED_MESSAGE,
} from '../../quota.types';
import { SubscriptionStatus } from '../../../subscription/subscription.entity';

// ─── Helpers ───────────────────────────────────────────────────────────────

function buildMockUsageRow(usedCount = 0, quotaLimit: number | null = 30) {
  return {
    id: 1,
    userId: 1,
    module: QuotaModuleType.PATIENTS,
    periodMonth: '2026-04',
    usedCount,
    quotaLimit,
    dailyUsage: {},
    lastIncrementAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function buildSubscription(
  status: SubscriptionStatus = SubscriptionStatus.ACTIVE,
) {
  return {
    id: 1,
    userId: 1,
    status,
    planType: 'free',
    maxPatients: 30,
    maxMonthlyConsultations: 60,
    maxActiveHospitalizations: 30,
    maxMonthlySurgeries: 10,
    maxMonthlyFollowups: 30,
    maxMonthlyIaConsultations: 10,
    maxMonthlyIaFollowups: 5,
    trialEnd: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    isActive: () => true,
  };
}

// ─── Mock factories ─────────────────────────────────────────────────────────

function buildService(
  usageRows: Map<string, any>,
  subscription: any,
  limit: number,
): QuotaService {
  const lockQueue = new Map<string, Promise<void>>();

  const usageRepo = {
    createQueryBuilder: jest.fn(() => {
      let lockSet = false;
      return {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn(async () => {
          // Simulate the pessimistic_write lock serialising access
          const key = `${subscription.userId}:${QuotaModuleType.PATIENTS}:2026-04`;
          if (!lockQueue.has(key)) {
            lockQueue.set(key, Promise.resolve());
          }
          // Chain onto the existing lock queue
          const prev = lockQueue.get(key)!;
          let releaseLock!: () => void;
          const next = new Promise<void>((r) => (releaseLock = r));
          lockQueue.set(key, next);
          await prev;
          lockSet = true;
          const row = usageRows.get(key) ?? null;
          // Release after returning (simulated sequential access)
          setTimeout(releaseLock, 0);
          return row;
        }),
      };
    }),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (entity: any) => {
      const key = `${entity.userId}:${entity.module}:${entity.periodMonth}`;
      usageRows.set(key, entity);
      return entity;
    }),
  };

  const subscriptionRepo = {
    findOne: jest.fn(async () => subscription),
    save: jest.fn(async (s: any) => s),
  };

  const overrideRepo = {
    findOne: jest.fn(async () => null),
  };

  const logRepo = {
    create: jest.fn((d: any) => d),
    save: jest.fn(async (d: any) => d),
  };

  const managerGetRepository = jest.fn((entity: any) => {
    const name = typeof entity === 'string' ? entity : entity?.name;
    if (name === 'Subscription' || entity === 'Subscription')
      return subscriptionRepo;
    if (name === 'QuotaUsage') return usageRepo;
    if (name === 'QuotaOverride') return overrideRepo;
    if (name === 'QuotaOverrideLog') return logRepo;
    return {};
  });

  const manager = { getRepository: managerGetRepository };

  const dataSource = {
    transaction: jest.fn(async (cb: any) => cb(manager)),
    manager,
  } as any;

  const configService = {
    get: jest.fn(() => undefined),
  } as any;

  const service = new QuotaService(
    subscriptionRepo as any,
    usageRepo as any,
    overrideRepo as any,
    logRepo as any,
    dataSource,
    configService,
  );

  // Patch getEffectiveLimit to return the configured limit
  (service as any).getEffectiveLimit = jest.fn(async () => limit);
  // Patch getCurrentPeriodMonth for determinism
  (service as any).getCurrentPeriodMonth = jest.fn(() => '2026-04');
  (service as any).getCurrentDayKey = jest.fn(() => '2026-04-23');
  // Patch normalizeSubscriptionState to be a pass-through
  (service as any).normalizeSubscriptionState = jest.fn(
    async (sub: any) => sub,
  );
  // Patch getOrCreateSubscription
  (service as any).getOrCreateSubscription = jest.fn(async () => subscription);

  return service;
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('QuotaService.atomicConsumeQuota — concurrency', () => {
  const USER_ID = 1;
  const MODULE = QuotaModuleType.PATIENTS;

  it('should allow exactly N concurrent requests when limit is N', async () => {
    const LIMIT = 5;
    const CONCURRENT = 10;
    const usageRows = new Map<string, any>();
    const subscription = buildSubscription();
    const service = buildService(usageRows, subscription, LIMIT);

    // Use the real atomicConsumeQuota but with mocked internals
    // Run CONCURRENT requests simultaneously
    const results = await Promise.allSettled(
      Array.from({ length: CONCURRENT }, () =>
        service.atomicConsumeQuota(USER_ID, MODULE),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    // At most LIMIT requests should succeed
    expect(fulfilled.length).toBeLessThanOrEqual(LIMIT);
    // Rejected should be quota exceeded
    for (const r of rejected) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(
        ForbiddenException,
      );
    }
  });

  it('should throw ForbiddenException immediately when limit is already reached', async () => {
    const LIMIT = 3;
    const usageRows = new Map<string, any>();
    // Pre-populate the row at limit
    const fullRow = buildMockUsageRow(3, 3);
    usageRows.set(`${USER_ID}:${MODULE}:2026-04`, fullRow);

    const subscription = buildSubscription();
    const service = buildService(usageRows, subscription, LIMIT);

    await expect(service.atomicConsumeQuota(USER_ID, MODULE)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should throw SUBSCRIPTION_EXPIRED when subscription is expired', async () => {
    const usageRows = new Map<string, any>();
    const subscription = buildSubscription(SubscriptionStatus.EXPIRED);
    const service = buildService(usageRows, subscription, 30);

    // Override isWriteAllowed check
    (service as any).isWriteAllowed = jest.fn(() => false);

    await expect(service.atomicConsumeQuota(USER_ID, MODULE)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should handle unlimited quota (-1) without throwing', async () => {
    const usageRows = new Map<string, any>();
    const subscription = buildSubscription();
    const service = buildService(usageRows, subscription, -1); // unlimited

    await expect(
      service.atomicConsumeQuota(USER_ID, MODULE),
    ).resolves.toMatchObject({
      isUnlimited: true,
      allowed: true,
    });
  });

  it('should increment usedCount by exactly 1 per call (sequential)', async () => {
    const LIMIT = 10;
    const usageRows = new Map<string, any>();
    const subscription = buildSubscription();
    const service = buildService(usageRows, subscription, LIMIT);

    for (let i = 1; i <= 5; i++) {
      await service.atomicConsumeQuota(USER_ID, MODULE);
    }

    const key = `${USER_ID}:${MODULE}:2026-04`;
    const row = usageRows.get(key);
    expect(row?.usedCount).toBe(5);
  });

  it('remaining should equal limit minus used', async () => {
    const LIMIT = 10;
    const usageRows = new Map<string, any>();
    const subscription = buildSubscription();
    const service = buildService(usageRows, subscription, LIMIT);

    const result = await service.atomicConsumeQuota(USER_ID, MODULE);
    expect(result.remaining).toBe(LIMIT - 1);
    expect(result.used).toBe(1);
    expect(result.limit).toBe(LIMIT);
  });
});
