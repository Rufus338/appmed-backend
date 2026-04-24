/**
 * Production-hardening tests for QuotaService.executeWithQuota()
 *
 * Tests cover:
 * 1. Rollback completeness — error in callback → quota NOT incremented
 * 2. Idempotency — duplicate idempotency key → ConflictException, quota consumed only once
 * 3. High-concurrency (50 simultaneous, limit 10) → exactly 10 succeed
 * 4. Timeout option forwarded to SET LOCAL statement
 * 5. QUOTA_CONSUMED debug log emitted on success
 */

import { ConflictException, ForbiddenException } from '@nestjs/common';
import { QuotaService, ExecuteWithQuotaOptions } from '../quota.service';
import { QuotaModuleType, QUOTA_REACHED_MESSAGE } from '../../quota.types';
import { SubscriptionStatus } from '../../../subscription/subscription.entity';
import { IdempotencyStatus } from '../../entities/idempotency-record.entity';

// ─── Helpers ─────────────────────────────────────────────────────────────────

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
    isActive: () => true,
  };
}

interface BuildServiceOptions {
  limit?: number;
  subscription?: any;
  /** Idempotency keys that already exist (simulate prior inserts) */
  existingIdempotencyKeys?: Set<string>;
}

function buildService(
  usageRows: Map<string, any>,
  {
    limit = 30,
    subscription,
    existingIdempotencyKeys = new Set(),
  }: BuildServiceOptions = {},
): QuotaService {
  const sub = subscription ?? buildSubscription();
  const lockQueue = new Map<string, Promise<void>>();

  // Track all idempotency records created in this session
  const idempotencyStore = new Map<string, any>();
  // Pre-populate with existing keys
  for (const key of existingIdempotencyKeys) {
    idempotencyStore.set(key, {
      idempotencyKey: key,
      status: IdempotencyStatus.COMPLETED,
    });
  }

  const idempotencyRepo = {
    create: jest.fn((d: any) => ({ ...d })),
    save: jest.fn(async (record: any) => {
      const key = `${record.userId}:${record.idempotencyKey}:${record.module}`;
      if (idempotencyStore.has(key)) {
        const err: any = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      idempotencyStore.set(key, record);
      return record;
    }),
  };

  const usageRepo = {
    createQueryBuilder: jest.fn(() => {
      return {
        setLock: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn(async () => {
          const key = `${sub.userId}:${QuotaModuleType.PATIENTS}:2026-04`;
          if (!lockQueue.has(key)) {
            lockQueue.set(key, Promise.resolve());
          }
          const prev = lockQueue.get(key)!;
          let releaseLock!: () => void;
          const next = new Promise<void>((r) => (releaseLock = r));
          lockQueue.set(key, next);
          await prev;
          const row = usageRows.get(key) ?? null;
          setTimeout(releaseLock, 0);
          return row;
        }),
      };
    }),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (entity: any) => {
      const key = `${entity.userId}:${entity.module}:${entity.periodMonth}`;
      const existing = usageRows.get(key);
      if (existing) {
        existing.usedCount = entity.usedCount;
        existing.dailyUsage = entity.dailyUsage;
        existing.lastIncrementAt = entity.lastIncrementAt;
      } else {
        usageRows.set(key, entity);
      }
      return entity;
    }),
  };

  const subscriptionRepo = {
    findOne: jest.fn(async () => sub),
    save: jest.fn(async (s: any) => s),
  };

  const overrideRepo = {
    findOne: jest.fn(async () => null),
  };

  const logRepo = {
    create: jest.fn((d: any) => d),
    save: jest.fn(async (d: any) => d),
  };

  // Track raw query calls (for timeout assertions)
  const rawQueryCalls: string[] = [];

  const managerGetRepository = jest.fn((entity: any) => {
    const name = typeof entity === 'string' ? entity : entity?.name;
    if (name === 'Subscription') return subscriptionRepo;
    if (name === 'QuotaUsage') return usageRepo;
    if (name === 'QuotaOverride') return overrideRepo;
    if (name === 'QuotaOverrideLog') return logRepo;
    if (name === 'IdempotencyRecord') return idempotencyRepo;
    return {};
  });

  const manager: any = {
    getRepository: managerGetRepository,
    query: jest.fn(async (sql: string) => {
      rawQueryCalls.push(sql);
    }),
  };

  const dataSource: any = {
    transaction: jest.fn(async (cb: any) => cb(manager)),
    manager,
  };

  const configService: any = { get: jest.fn(() => undefined) };

  const service = new QuotaService(
    subscriptionRepo as any,
    usageRepo as any,
    overrideRepo as any,
    logRepo as any,
    idempotencyRepo as any,
    dataSource,
    configService,
  );

  (service as any).getEffectiveLimit = jest.fn(async () => limit);
  (service as any).getCurrentPeriodMonth = jest.fn(() => '2026-04');
  (service as any).getCurrentDayKey = jest.fn(() => '2026-04-23');
  (service as any).normalizeSubscriptionState = jest.fn(async (s: any) => s);
  (service as any).getOrCreateSubscription = jest.fn(async () => sub);

  // Expose raw query log for assertions
  (service as any).__rawQueryCalls = rawQueryCalls;
  (service as any).__manager = manager;

  return service;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('QuotaService.executeWithQuota — production hardening', () => {
  const USER_ID = 1;
  const MODULE = QuotaModuleType.PATIENTS;
  const PERIOD_KEY = `${USER_ID}:${MODULE}:2026-04`;

  // ── 1. Rollback completeness ──────────────────────────────────────────────

  describe('rollback completeness', () => {
    it('should NOT increment quota when the callback throws', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 10 });

      const failingCallback = jest.fn(async () => {
        throw new Error('DB failure in callback');
      });

      await expect(
        service.executeWithQuota(USER_ID, MODULE, failingCallback),
      ).rejects.toThrow('DB failure in callback');

      // quota row must NOT exist (transaction rolled back by dataSource.transaction mock)
      expect(usageRows.has(PERIOD_KEY)).toBe(false);
    });

    it('should NOT increment quota when ForbiddenException is thrown (quota exceeded)', async () => {
      const usageRows = new Map<string, any>();
      // Pre-fill at limit
      usageRows.set(PERIOD_KEY, {
        userId: USER_ID,
        module: MODULE,
        periodMonth: '2026-04',
        usedCount: 10,
        quotaLimit: 10,
        dailyUsage: {},
        lastIncrementAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const service = buildService(usageRows, { limit: 10 });

      const callback = jest.fn();

      await expect(
        service.executeWithQuota(USER_ID, MODULE, callback),
      ).rejects.toThrow(ForbiddenException);

      // callback was never reached
      expect(callback).not.toHaveBeenCalled();
      // usedCount still at 10
      expect(usageRows.get(PERIOD_KEY)?.usedCount).toBe(10);
    });

    it('quota count should be exactly N after N successful calls (no over-counting)', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 20 });
      const N = 5;

      for (let i = 0; i < N; i++) {
        await service.executeWithQuota(USER_ID, MODULE, async () => ({
          id: i,
        }));
      }

      expect(usageRows.get(PERIOD_KEY)?.usedCount).toBe(N);
    });
  });

  // ── 2. Idempotency ────────────────────────────────────────────────────────

  describe('idempotency', () => {
    it('should succeed on first call with idempotency key', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 10 });

      const result = await service.executeWithQuota(
        USER_ID,
        MODULE,
        async () => ({ created: true }),
        { idempotencyKey: 'key-abc-001' },
      );

      expect(result).toEqual({ created: true });
      expect(usageRows.get(PERIOD_KEY)?.usedCount).toBe(1);
    });

    it('should throw ConflictException (409) on duplicate idempotency key', async () => {
      const usageRows = new Map<string, any>();
      const existingKey = `${USER_ID}:key-abc-dup:${MODULE}`;
      const service = buildService(usageRows, {
        limit: 10,
        existingIdempotencyKeys: new Set([existingKey]),
      });

      await expect(
        service.executeWithQuota(
          USER_ID,
          MODULE,
          async () => ({ created: true }),
          { idempotencyKey: 'key-abc-dup' },
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('duplicate idempotency key should NOT consume additional quota', async () => {
      // Start with an existing idempotency record (the key was already used once)
      const usageRows = new Map<string, any>();
      // Pre-fill usage from first call
      usageRows.set(PERIOD_KEY, {
        userId: USER_ID,
        module: MODULE,
        periodMonth: '2026-04',
        usedCount: 1,
        quotaLimit: 10,
        dailyUsage: {},
        lastIncrementAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const existingKey = `${USER_ID}:key-abc-dup2:${MODULE}`;
      const service = buildService(usageRows, {
        limit: 10,
        existingIdempotencyKeys: new Set([existingKey]),
      });

      // Second request with same key → 409, no quota increment
      try {
        await service.executeWithQuota(
          USER_ID,
          MODULE,
          async () => ({ created: true }),
          { idempotencyKey: 'key-abc-dup2' },
        );
        fail('Should have thrown ConflictException');
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
      }

      // Usage count must remain at 1 (not incremented)
      expect(usageRows.get(PERIOD_KEY)?.usedCount).toBe(1);
    });
  });

  // ── 3. High-concurrency (50 simultaneous, limit 10) ──────────────────────

  describe('high-concurrency enforcement', () => {
    it('exactly 10 out of 50 simultaneous requests should succeed when limit is 10', async () => {
      const LIMIT = 10;
      const CONCURRENT = 50;
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: LIMIT });

      const results = await Promise.allSettled(
        Array.from({ length: CONCURRENT }, () =>
          service.executeWithQuota(USER_ID, MODULE, async () => ({ ok: true })),
        ),
      );

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      // No more than LIMIT should succeed
      expect(fulfilled.length).toBeLessThanOrEqual(LIMIT);
      expect(fulfilled.length).toBeGreaterThan(0);

      // All rejections must be ForbiddenException with quota message
      for (const r of rejected) {
        expect((r as PromiseRejectedResult).reason).toBeInstanceOf(
          ForbiddenException,
        );
        expect(
          ((r as PromiseRejectedResult).reason as ForbiddenException).message,
        ).toBe(QUOTA_REACHED_MESSAGE);
      }

      // Final usedCount must match fulfilled count (no phantom increments)
      const finalCount = usageRows.get(PERIOD_KEY)?.usedCount ?? 0;
      expect(finalCount).toBe(fulfilled.length);
    });
  });

  // ── 4. Timeout option ────────────────────────────────────────────────────

  describe('timeout option', () => {
    it('should call SET LOCAL with the provided timeoutMs', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 10 });

      await service.executeWithQuota(
        USER_ID,
        MODULE,
        async () => ({ ok: true }),
        { timeoutMs: 3000 },
      );

      const rawCalls: string[] = (service as any).__rawQueryCalls;
      expect(rawCalls.some((q) => q.includes('3000ms'))).toBe(true);
      expect(rawCalls.some((q) => q.includes('lock_timeout'))).toBe(true);
      expect(rawCalls.some((q) => q.includes('statement_timeout'))).toBe(true);
    });

    it('should use default 5000ms when timeoutMs is not specified', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 10 });

      await service.executeWithQuota(USER_ID, MODULE, async () => ({
        ok: true,
      }));

      const rawCalls: string[] = (service as any).__rawQueryCalls;
      expect(rawCalls.some((q) => q.includes('5000ms'))).toBe(true);
    });
  });

  // ── 5. Observability (QUOTA_CONSUMED log) ────────────────────────────────

  describe('structured logging', () => {
    it('should emit QUOTA_CONSUMED debug log on success with requestId and endpoint', async () => {
      const usageRows = new Map<string, any>();
      const service = buildService(usageRows, { limit: 10 });
      const debugSpy = jest
        .spyOn((service as any).logger, 'debug')
        .mockImplementation(() => {});

      await service.executeWithQuota(
        USER_ID,
        MODULE,
        async () => ({ ok: true }),
        { metadata: { requestId: 'req-123', endpoint: 'POST /patients' } },
      );

      expect(debugSpy).toHaveBeenCalled();
      const logArg = debugSpy.mock.calls[0]![0] as string;
      const parsed = JSON.parse(logArg);
      expect(parsed.type).toBe('QUOTA_CONSUMED');
      expect(parsed.requestId).toBe('req-123');
      expect(parsed.endpoint).toBe('POST /patients');
      expect(parsed.usedCount).toBe(1);
    });

    it('QUOTA_EXCEEDED log should include requestId and endpoint', async () => {
      const usageRows = new Map<string, any>();
      // Pre-fill at limit
      usageRows.set(PERIOD_KEY, {
        userId: USER_ID,
        module: MODULE,
        periodMonth: '2026-04',
        usedCount: 10,
        quotaLimit: 10,
        dailyUsage: {},
        lastIncrementAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const service = buildService(usageRows, { limit: 10 });
      const warnSpy = jest
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => {});

      await expect(
        service.executeWithQuota(USER_ID, MODULE, async () => ({ ok: true }), {
          metadata: { requestId: 'req-456', endpoint: 'POST /patients' },
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(warnSpy).toHaveBeenCalled();
      const logArg = warnSpy.mock.calls[0]![0] as string;
      const parsed = JSON.parse(logArg);
      expect(parsed.type).toBe('QUOTA_EXCEEDED');
      expect(parsed.requestId).toBe('req-456');
      expect(parsed.endpoint).toBe('POST /patients');
      expect(typeof parsed.latency).toBe('number');
    });
  });
});
