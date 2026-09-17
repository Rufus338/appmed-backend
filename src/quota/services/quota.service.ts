import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  DEFAULT_BILLING_DAYS,
  DEFAULT_TRIAL_DAYS,
  applyPlanConfig,
  ensureSubscriptionDefaults,
  getPlanConfig,
  resolvePlanType,
} from '../../subscription/subscription-plan.config';
import {
  PlanType,
  Subscription,
  SubscriptionStatus,
  SubscriptionBillingCycle,
  SubscriptionModulesEnabled,
  normalizeSubscriptionModulesEnabled,
} from '../../subscription/subscription.entity';
import { QuotaUsage } from '../entities/quota-usage.entity';
import { QuotaOverride } from '../entities/quota-override.entity';
import { QuotaOverrideLog } from '../entities/quota-override-log.entity';
import {
  QuotaCheckResult,
  QuotaModuleType,
  QUOTA_REACHED_MESSAGE,
  SUBSCRIPTION_MODULE_DISABLED_MESSAGE,
  SUBSCRIPTION_EXPIRED_MESSAGE,
} from '../quota.types';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { User } from '../../user/user.entity';
import {
  IdempotencyRecord,
  IdempotencyStatus,
} from '../entities/idempotency-record.entity';
import { DeploymentService } from '../../deployment/deployment.service';
import { EntitlementService } from '../../deployment/entitlement/entitlement.service';
import { EntitlementModule } from '../../deployment/entitlement/entitlement.types';

/** TTL for idempotency records (hours). After this, retries are no longer deduplicated. */
const IDEMPOTENCY_TTL_HOURS = 24;

/**
 * Options for executeWithQuota().
 *
 * idempotencyKey — Client-generated UUID to make the operation idempotent.
 *                  Duplicate keys within TTL raise ConflictException (HTTP 409).
 * timeoutMs      — Statement timeout for the transaction (default: 5000ms).
 *                  Protects against lock contention / slow callbacks.
 * metadata       — Additional fields attached to all log entries for this call.
 *                  requestId and endpoint are displayed in QUOTA_EXCEEDED logs.
 */
export interface ExecuteWithQuotaOptions {
  idempotencyKey?: string;
  timeoutMs?: number;
  bypassLimit?: boolean; // ✅ Bypass limit check (useful for owners)
  metadata?: {
    requestId?: string;
    endpoint?: string;
    [key: string]: unknown;
  };
}

interface OverrideQuotaOptions {
  reason?: string;
  changedBy?: number;
  expiresAt?: Date | null;
}

@Injectable()
export class QuotaService {
  private readonly logger = new Logger(QuotaService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(QuotaUsage)
    private readonly quotaUsageRepository: Repository<QuotaUsage>,
    @InjectRepository(QuotaOverride)
    private readonly quotaOverrideRepository: Repository<QuotaOverride>,
    @InjectRepository(QuotaOverrideLog)
    private readonly quotaOverrideLogRepository: Repository<QuotaOverrideLog>,
    @InjectRepository(IdempotencyRecord)
    private readonly idempotencyRepository: Repository<IdempotencyRecord>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    @Optional()
    private readonly deploymentService?: DeploymentService,
    @Optional()
    private readonly entitlementService?: EntitlementService,
  ) {}

  /**
   * Soft read-only quota check (no lock, no increment).
   * Safe for UX-early-feedback (guards, UI hints). MUST NOT be used as the sole enforcement gate.
   * Use atomicConsumeQuota() for actual resource creation.
   */
  async checkQuota(
    userId: number,
    module: QuotaModuleType,
  ): Promise<QuotaCheckResult> {
    const snapshot = await this.getQuotaState(userId, module);

    if (snapshot.reason === 'module_disabled') {
      this.emitQuotaExceededLog(
        userId,
        module,
        snapshot.used,
        snapshot.limit,
        'module_disabled',
      );
      throw new ForbiddenException(SUBSCRIPTION_MODULE_DISABLED_MESSAGE);
    }

    if (snapshot.status === SubscriptionStatus.EXPIRED || !snapshot.allowed) {
      if (snapshot.status === SubscriptionStatus.EXPIRED) {
        this.emitQuotaExceededLog(
          userId,
          module,
          snapshot.used,
          snapshot.limit,
          'subscription_expired',
        );
        throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
      }
      this.emitQuotaExceededLog(
        userId,
        module,
        snapshot.used,
        snapshot.limit,
        'limit_reached_soft_check',
      );
      throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
    }

    return snapshot;
  }

  async incrementUsage(
    userId: number,
    module: QuotaModuleType,
  ): Promise<QuotaCheckResult> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      let subscription = await this.getOrCreateSubscription(userId, manager);
      subscription = await this.normalizeSubscriptionState(
        subscription,
        manager,
      );

      if (
        !this.isWriteAllowed(subscription) ||
        !(await this.isWriteAllowedForMode(userId, subscription))
      ) {
        throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
      }

      this.assertModuleEnabled(subscription, module, userId);

      const periodMonth = this.getCurrentPeriodMonth();
      const limit = await this.getEffectiveLimit(
        userId,
        module,
        subscription,
        manager,
      );
      const isUnlimited = limit < 0;

      const usageRepo = manager.getRepository(QuotaUsage);
      let usage = await usageRepo
        .createQueryBuilder('usage')
        .setLock('pessimistic_write')
        .where('usage.userId = :userId', { userId })
        .andWhere('usage.module = :module', { module })
        .andWhere('usage.periodMonth = :periodMonth', { periodMonth })
        .getOne();

      if (!usage) {
        usage = usageRepo.create({
          userId,
          module,
          periodMonth,
          usedCount: 0,
          quotaLimit: isUnlimited ? null : limit,
          dailyUsage: {},
        });
      }

      if (!isUnlimited && usage.usedCount >= limit) {
        throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
      }

      const dayKey = this.getCurrentDayKey();
      const dailyUsage = { ...(usage.dailyUsage ?? {}) };
      dailyUsage[dayKey] = (dailyUsage[dayKey] ?? 0) + 1;

      usage.usedCount += 1;
      usage.quotaLimit = isUnlimited ? null : limit;
      usage.dailyUsage = dailyUsage;
      usage.lastIncrementAt = new Date();

      await this.saveUsageWithRetry(
        usageRepo,
        usage,
        userId,
        module,
        periodMonth,
        limit,
        isUnlimited,
      );

      return {
        allowed: true,
        userId,
        module,
        status: subscription.status,
        periodMonth,
        used: usage.usedCount,
        remaining: isUnlimited ? -1 : Math.max(0, limit - usage.usedCount),
        limit,
        isUnlimited,
      };
    });
  }

  /**
   * ATOMIC CONSUME QUOTA — check + increment in ONE transaction with SELECT FOR UPDATE.
   * Replaces the unsafe two-step pattern: checkQuota() followed by incrementUsage().
   * Handles INSERT race conditions via retry on unique-constraint violation.
   */
  async atomicConsumeQuota(
    userId: number,
    module: QuotaModuleType,
  ): Promise<QuotaCheckResult> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      let subscription = await this.getOrCreateSubscription(userId, manager);
      subscription = await this.normalizeSubscriptionState(
        subscription,
        manager,
      );

      if (
        !this.isWriteAllowed(subscription) ||
        !(await this.isWriteAllowedForMode(userId, subscription))
      ) {
        this.emitQuotaExceededLog(userId, module, 0, 0, 'subscription_expired');
        throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
      }

      this.assertModuleEnabled(subscription, module, userId);

      const periodMonth = this.getCurrentPeriodMonth();
      const limit = await this.getEffectiveLimit(
        userId,
        module,
        subscription,
        manager,
      );
      const isUnlimited = limit < 0;
      const usageRepo = manager.getRepository(QuotaUsage);

      // PESSIMISTIC WRITE LOCK — prevents concurrent reads from both passing the quota check
      let usage = await usageRepo
        .createQueryBuilder('usage')
        .setLock('pessimistic_write')
        .where('usage.userId = :userId', { userId })
        .andWhere('usage.module = :module', { module })
        .andWhere('usage.periodMonth = :periodMonth', { periodMonth })
        .getOne();

      const currentUsed = usage?.usedCount ?? 0;

      // ✅ OWNER BYPASS: Check if we should bypass the limit
      const bypassLimit = (arguments[2] as any)?.bypassLimit === true;

      if (!isUnlimited && currentUsed >= limit && !bypassLimit) {
        this.emitQuotaExceededLog(
          userId,
          module,
          currentUsed,
          limit,
          'limit_reached',
        );
        throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
      }

      if (bypassLimit && !isUnlimited && currentUsed >= limit) {
        this.logger.log(
          `[QuotaService] 🔓 OWNER BYPASS (Atomic) - Quota dépassé mais autorisé pour ${module} (User: ${userId}, Limit: ${limit}, Used: ${currentUsed})`,
        );
      }

      if (!usage) {
        usage = usageRepo.create({
          userId,
          module,
          periodMonth,
          usedCount: 0,
          quotaLimit: isUnlimited ? null : limit,
          dailyUsage: {},
        });
      }

      const dayKey = this.getCurrentDayKey();
      const dailyUsage = { ...(usage.dailyUsage ?? {}) };
      dailyUsage[dayKey] = (dailyUsage[dayKey] ?? 0) + 1;

      usage.usedCount += 1;
      usage.quotaLimit = isUnlimited ? null : limit;
      usage.dailyUsage = dailyUsage;
      usage.lastIncrementAt = new Date();

      await this.saveUsageWithRetry(
        usageRepo,
        usage,
        userId,
        module,
        periodMonth,
        limit,
        isUnlimited,
      );

      return {
        allowed: true,
        userId,
        module,
        status: subscription.status,
        periodMonth,
        used: usage.usedCount,
        remaining: isUnlimited ? -1 : Math.max(0, limit - usage.usedCount),
        limit,
        isUnlimited,
      };
    });
  }

  /**
   * EXECUTE WITH QUOTA — quota check + resource creation in ONE atomic transaction.
   *
   * Flow:
   *   BEGIN
   *   → SELECT quota FOR UPDATE          (serialize concurrent requests)
   *   → check limit                      (reject if exceeded — ROLLBACK)
   *   → callback(manager)                (resource creation using the same transaction)
   *   → INCREMENT quota                  (only reached if callback succeeded)
   *   COMMIT
   *
   * Guarantees:
   *   • No quota consumed without a real resource being created.
   *   • No resource created without quota being consumed.
   *   • Any error (quota exceeded OR callback failure) rolls back everything.
   *   • Idempotent when `options.idempotencyKey` is provided — duplicate requests
   *     within TTL return HTTP 409 instead of double-consuming quota.
   *   • Statement timeout protects against lock contention (default 5 000 ms).
   *
   * @param userId   Tenant owner ID whose quota applies.
   * @param module   The quota module being consumed.
   * @param callback Receives the active EntityManager; must use it for all DB writes.
   * @param options  Optional: idempotencyKey, timeoutMs, metadata for observability.
   */
  async executeWithQuota<T>(
    userId: number,
    module: QuotaModuleType,
    callback: (manager: EntityManager) => Promise<T>,
    options?: ExecuteWithQuotaOptions,
  ): Promise<T> {
    const startedAt = Date.now();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      // 0. Statement + lock timeout — prevents transactions hanging under lock contention
      const timeoutMs = options?.timeoutMs ?? 5000;
      await manager.query(
        `SET LOCAL lock_timeout = '${timeoutMs}ms'; SET LOCAL statement_timeout = '${timeoutMs}ms';`,
      );

      // 0b. Idempotency check — client-generated key deduplicates retries
      const { idempotencyKey, metadata } = options ?? {};
      if (idempotencyKey) {
        const idempotencyRepo = manager.getRepository(IdempotencyRecord);

        // Try to insert. If the unique constraint fires, the operation already ran.
        try {
          const expiresAt = new Date(
            Date.now() + IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000,
          );
          const record = idempotencyRepo.create({
            userId,
            idempotencyKey,
            module,
            status: IdempotencyStatus.PROCESSING,
            expiresAt,
          });
          await idempotencyRepo.save(record);
        } catch (err: unknown) {
          const isDuplicate =
            (err as any)?.code === '23505' ||
            (err as any)?.message?.includes('duplicate key');
          if (isDuplicate) {
            this.logger.warn(
              JSON.stringify({
                type: 'QUOTA_IDEMPOTENT_DUPLICATE',
                userId,
                module,
                idempotencyKey,
                requestId: metadata?.requestId,
                endpoint: metadata?.endpoint,
                timestamp: new Date().toISOString(),
              }),
            );
            throw new ConflictException(
              `Duplicate request: idempotency key "${idempotencyKey}" already used for module ${module}.`,
            );
          }
          throw err;
        }
      }

      // 1. Subscription state (auto-create + normalize within this transaction)
      let subscription = await this.getOrCreateSubscription(userId, manager);
      subscription = await this.normalizeSubscriptionState(
        subscription,
        manager,
      );

      if (
        !this.isWriteAllowed(subscription) ||
        !(await this.isWriteAllowedForMode(userId, subscription))
      ) {
        this.emitQuotaExceededLog(
          userId,
          module,
          0,
          0,
          'subscription_expired',
          {
            requestId: metadata?.requestId,
            endpoint: metadata?.endpoint,
            latency: Date.now() - startedAt,
          },
        );
        throw new ForbiddenException(SUBSCRIPTION_EXPIRED_MESSAGE);
      }

      this.assertModuleEnabled(subscription, module, userId);

      const periodMonth = this.getCurrentPeriodMonth();
      const limit = await this.getEffectiveLimit(
        userId,
        module,
        subscription,
        manager,
      );
      const isUnlimited = limit < 0;
      const usageRepo = manager.getRepository(QuotaUsage);

      // 2. SELECT FOR UPDATE — only one concurrent request can advance past this point
      const usage = await usageRepo
        .createQueryBuilder('usage')
        .setLock('pessimistic_write')
        .where('usage.userId = :userId', { userId })
        .andWhere('usage.module = :module', { module })
        .andWhere('usage.periodMonth = :periodMonth', { periodMonth })
        .getOne();

      const currentUsed = usage?.usedCount ?? 0;

      // ✅ OWNER BYPASS: Check if we should bypass the limit
      if (!isUnlimited && currentUsed >= limit && !options?.bypassLimit) {
        this.emitQuotaExceededLog(
          userId,
          module,
          currentUsed,
          limit,
          'limit_reached',
          {
            requestId: metadata?.requestId,
            endpoint: metadata?.endpoint,
            latency: Date.now() - startedAt,
          },
        );
        throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
      }

      if (options?.bypassLimit && !isUnlimited && currentUsed >= limit) {
        this.logger.log(
          `[QuotaService] 🔓 OWNER BYPASS - Quota dépassé mais autorisé pour ${module} (User: ${userId}, Limit: ${limit}, Used: ${currentUsed})`,
        );
      }

      // 4. Create the resource (callback uses the same transaction manager)
      const result = await callback(manager);

      // 5. Increment quota — executed only when callback succeeded, in same transaction
      const dayKey = this.getCurrentDayKey();
      const dailyUsage = { ...(usage?.dailyUsage ?? {}) };
      dailyUsage[dayKey] = (dailyUsage[dayKey] ?? 0) + 1;

      if (!usage) {
        const newUsage = usageRepo.create({
          userId,
          module,
          periodMonth,
          usedCount: 1,
          quotaLimit: isUnlimited ? null : limit,
          dailyUsage,
          lastIncrementAt: new Date(),
        });
        await this.saveUsageWithRetry(
          usageRepo,
          newUsage,
          userId,
          module,
          periodMonth,
          limit,
          isUnlimited,
        );
      } else {
        usage.usedCount += 1;
        usage.quotaLimit = isUnlimited ? null : limit;
        usage.dailyUsage = dailyUsage;
        usage.lastIncrementAt = new Date();
        await this.saveUsageWithRetry(
          usageRepo,
          usage,
          userId,
          module,
          periodMonth,
          limit,
          isUnlimited,
        );
      }

      this.logger.debug(
        JSON.stringify({
          type: 'QUOTA_CONSUMED',
          userId,
          module,
          usedCount: currentUsed + 1,
          limit: isUnlimited ? 'unlimited' : limit,
          periodMonth,
          latency: Date.now() - startedAt,
          requestId: metadata?.requestId,
          endpoint: metadata?.endpoint,
          idempotencyKey: idempotencyKey ?? null,
          timestamp: new Date().toISOString(),
        }),
      );

      return result;
    });
  }

  /**
   * CHECK STAFF LIMIT — verifies that the structure has not exceeded its maxStaff.
   * @param structureId  UUID publicId of the structure (User.publicId)
   * @param manager      optional entity manager when called inside a transaction
   */
  async checkStaffLimit(
    structureId: string,
    manager?: DataSource['manager'],
  ): Promise<void> {
    const em = manager ?? this.dataSource.manager;

    // Resolve structureId (UUID publicId) → integer userId
    const user = await em
      .getRepository(User)
      .findOne({ where: { publicId: structureId } });

    if (!user) return; // If user not found, let other guards handle it

    const userId: number = user.id;

    let subscription = await em
      .getRepository(Subscription)
      .findOne({ where: { userId } });

    if (!subscription) return; // No subscription → no limit enforced here

    subscription = await this.normalizeSubscriptionState(subscription, em);

    const maxStaff = await this.getEffectiveLimit(
      userId,
      QuotaModuleType.STAFF,
      subscription,
      em,
    );

    if (maxStaff < 0) return; // Unlimited

    const activeCount = await em
      .getRepository(StaffMembership)
      .count({ where: { structureId, status: MembershipStatus.ACTIVE } });

    if (activeCount >= maxStaff) {
      this.logger.warn(
        `[STAFF_LIMIT_EXCEEDED] structureId=${structureId} userId=${userId} active=${activeCount} max=${maxStaff}`,
      );
      throw new ForbiddenException(
        `Limite du plan atteinte: votre plan permet au maximum ${maxStaff} membres de staff actifs. ` +
          `Veuillez mettre à niveau votre abonnement.`,
      );
    }
  }

  /**
   * Saves quota usage and handles the INSERT race condition (duplicate key on first row).
   * On conflict, reloads with a pessimistic lock and retries the increment.
   */
  private async saveUsageWithRetry(
    usageRepo: ReturnType<DataSource['manager']['getRepository']>,
    usage: QuotaUsage,
    userId: number,
    module: QuotaModuleType,
    periodMonth: string,
    limit: number,
    isUnlimited: boolean,
  ): Promise<void> {
    try {
      await (usageRepo as any).save(usage);
    } catch (err: any) {
      const isDuplicateKey =
        err?.code === '23505' ||
        err?.message?.includes('duplicate key') ||
        err?.message?.includes('UniqueConstraintViolationException');

      if (!isDuplicateKey) throw err;

      // Another concurrent request already created the row — reload with lock and retry
      this.logger.warn(
        `[QUOTA] Duplicate key on first insert userId=${userId} module=${module}, retrying with lock`,
      );

      const reloaded = await (usageRepo as any)
        .createQueryBuilder('usage')
        .setLock('pessimistic_write')
        .where('usage.userId = :userId', { userId })
        .andWhere('usage.module = :module', { module })
        .andWhere('usage.periodMonth = :periodMonth', { periodMonth })
        .getOne();

      if (!reloaded) {
        throw new InternalServerErrorException(
          'Erreur critique quota: impossible de recharger la ligne après conflit',
        );
      }

      if (!isUnlimited && reloaded.usedCount >= limit) {
        this.emitQuotaExceededLog(
          userId,
          module,
          reloaded.usedCount,
          limit,
          'limit_reached_on_retry',
        );
        throw new ForbiddenException(QUOTA_REACHED_MESSAGE);
      }

      reloaded.usedCount += 1;
      reloaded.lastIncrementAt = new Date();
      await (usageRepo as any).save(reloaded);
    }
  }

  /**
   * Emits a structured QUOTA_EXCEEDED audit log entry.
   *
   * @param userId   Tenant owner ID
   * @param module   Quota module that was exceeded
   * @param used     Current usage count at the time of the violation
   * @param limit    Configured limit
   * @param reason   Machine-readable reason code: 'limit_reached' | 'subscription_expired'
   * @param meta     Optional observability fields: requestId, endpoint, latency
   */
  private emitQuotaExceededLog(
    userId: number,
    module: QuotaModuleType,
    used: number,
    limit: number,
    reason: string,
    meta?: { requestId?: string; endpoint?: string; latency?: number },
  ): void {
    this.logger.warn(
      JSON.stringify({
        type: 'QUOTA_EXCEEDED',
        userId,
        module,
        used,
        limit,
        reason,
        requestId: meta?.requestId ?? null,
        endpoint: meta?.endpoint ?? null,
        latency: meta?.latency ?? null,
        timestamp: new Date().toISOString(),
      }),
    );
  }

  async getQuotaState(
    userId: number,
    module: QuotaModuleType,
  ): Promise<QuotaCheckResult> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      let subscription = await this.getOrCreateSubscription(userId, manager);
      subscription = await this.normalizeSubscriptionState(
        subscription,
        manager,
      );

      if (!this.isModuleEnabled(subscription, module)) {
        return {
          allowed: false,
          userId,
          module,
          status: subscription.status,
          periodMonth: this.getCurrentPeriodMonth(),
          used: 0,
          remaining: 0,
          limit: 0,
          isUnlimited: false,
          reason: 'module_disabled',
        };
      }

      const periodMonth = this.getCurrentPeriodMonth();
      const limit = await this.getEffectiveLimit(
        userId,
        module,
        subscription,
        manager,
      );
      const isUnlimited = limit < 0;
      const usage = await manager.getRepository(QuotaUsage).findOne({
        where: { userId, module, periodMonth },
      });

      const used = usage?.usedCount ?? 0;

      if (
        !this.isWriteAllowed(subscription) ||
        !(await this.isWriteAllowedForMode(userId, subscription))
      ) {
        return {
          allowed: false,
          userId,
          module,
          status: SubscriptionStatus.EXPIRED,
          periodMonth,
          used,
          remaining: 0,
          limit,
          isUnlimited,
          reason: 'subscription_expired',
        };
      }

      const allowed = isUnlimited || used < limit;
      const remaining = isUnlimited ? -1 : Math.max(0, limit - used);

      return {
        allowed,
        userId,
        module,
        status: subscription.status,
        periodMonth,
        used,
        remaining,
        limit,
        isUnlimited,
        reason: allowed ? undefined : 'quota_reached',
      };
    });
  }

  async resetMonthlyQuota(
    userId: number,
    periodMonth = this.getCurrentPeriodMonth(),
  ): Promise<number> {
    const result = await this.quotaUsageRepository.delete({
      userId,
      periodMonth,
    });
    return result.affected ?? 0;
  }

  async resetMonthlyQuotaForAll(
    periodMonth = this.getCurrentPeriodMonth(),
  ): Promise<number> {
    const result = await this.quotaUsageRepository.delete({ periodMonth });
    return result.affected ?? 0;
  }

  async cleanupOldQuotaUsage(retentionMonths = 6): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - retentionMonths);
    const cutoffMonth = cutoffDate.toISOString().slice(0, 7);

    const result = await this.quotaUsageRepository
      .createQueryBuilder()
      .delete()
      .from(QuotaUsage)
      .where('period_month < :cutoffMonth', { cutoffMonth })
      .execute();

    return result.affected ?? 0;
  }

  async overrideQuota(
    userId: number,
    module: QuotaModuleType,
    value: number,
    options: OverrideQuotaOptions = {},
  ): Promise<QuotaOverride> {
    const normalizedValue = Number.isFinite(value) ? Math.trunc(value) : value;

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const overrideRepo = manager.getRepository(QuotaOverride);
      const logRepo = manager.getRepository(QuotaOverrideLog);

      let current = await overrideRepo.findOne({
        where: { userId, module },
      });

      const oldLimit = current?.overrideLimit ?? null;

      if (!current) {
        current = overrideRepo.create({
          userId,
          module,
          overrideLimit: normalizedValue,
          reason: options.reason ?? null,
          isActive: true,
          expiresAt: options.expiresAt ?? null,
        });
      } else {
        current.overrideLimit = normalizedValue;
        current.reason = options.reason ?? current.reason;
        current.isActive = true;
        current.expiresAt = options.expiresAt ?? current.expiresAt;
      }

      const savedOverride = await overrideRepo.save(current);

      const logEntry = logRepo.create({
        userId,
        module,
        oldLimit,
        newLimit: normalizedValue,
        reason: options.reason ?? null,
        changedBy: options.changedBy ?? null,
      });
      await logRepo.save(logEntry);

      this.logger.log(
        `Override quota défini userId=${userId}, module=${module}, old=${oldLimit}, new=${normalizedValue}`,
      );

      return savedOverride;
    });
  }

  private getCurrentPeriodMonth(date = new Date()): string {
    return date.toISOString().slice(0, 7);
  }

  private getCurrentDayKey(date = new Date()): string {
    return date.toISOString().slice(0, 10);
  }

  private getTrialDays(): number {
    const value = Number(
      this.configService.get('SUBSCRIPTION_DEFAULT_TRIAL_DAYS') ??
        DEFAULT_TRIAL_DAYS,
    );
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TRIAL_DAYS;
  }

  private getBillingDays(): number {
    const value = Number(
      this.configService.get('SUBSCRIPTION_BILLING_PERIOD_DAYS') ??
        DEFAULT_BILLING_DAYS,
    );
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_BILLING_DAYS;
  }

  private addDays(base: Date, days: number): Date {
    const date = new Date(base);
    date.setDate(date.getDate() + days);
    return date;
  }

  private async getOrCreateSubscription(
    userId: number,
    manager: DataSource['manager'],
  ): Promise<Subscription> {
    const subscriptionRepo = manager.getRepository(Subscription);

    let subscription = await subscriptionRepo.findOne({
      where: { userId },
    });

    if (subscription) {
      ensureSubscriptionDefaults(subscription);
      return subscription;
    }

    // ✅ ON_PREMISE: aucune création d'abonnement SaaS (pas d'essai FREE).
    // On retourne un abonnement transitoire non persisté, sans limites SaaS.
    if (this.deploymentService && (await this.deploymentService.isOnPremise())) {
      const transient = subscriptionRepo.create({
        userId,
        status: SubscriptionStatus.ACTIVE,
        billingCycle: SubscriptionBillingCycle.MONTHLY,
      });
      applyPlanConfig(transient, PlanType.ENTERPRISE);
      transient.status = SubscriptionStatus.ACTIVE;
      transient.currentPeriodStart = new Date();
      transient.currentPeriodEnd = this.addDays(new Date(), 3650);
      return transient;
    }

    const now = new Date();
    const trialEnd = this.addDays(now, this.getTrialDays());

    const created = subscriptionRepo.create({
      userId,
      status: SubscriptionStatus.TRIALING,
      trialStart: now,
      trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
    });

    applyPlanConfig(created, PlanType.FREE);

    const saved = await subscriptionRepo.save(created);
    subscription = Array.isArray(saved) ? saved[0] : saved;
    this.logger.log(`Abonnement trial créé automatiquement userId=${userId}`);
    return subscription as Subscription;
  }

  private async normalizeSubscriptionState(
    subscription: Subscription,
    manager: DataSource['manager'],
  ): Promise<Subscription> {
    // ✅ ON_PREMISE: abonnement transitoire non persisté (pas d'id) — ne rien écrire.
    if (!subscription.id) {
      ensureSubscriptionDefaults(subscription);
      return subscription;
    }

    const now = new Date();
    const subscriptionRepo = manager.getRepository(Subscription);
    const originalBillingCycle = subscription.billingCycle;
    const originalModules = JSON.stringify(subscription.modulesEnabled || null);

    ensureSubscriptionDefaults(subscription);

    if (
      originalBillingCycle !== subscription.billingCycle ||
      originalModules !== JSON.stringify(subscription.modulesEnabled)
    ) {
      subscription = await subscriptionRepo.save(subscription);
    }

    if (
      subscription.status === SubscriptionStatus.TRIALING &&
      subscription.trialEnd &&
      subscription.trialEnd.getTime() < now.getTime()
    ) {
      subscription.status = SubscriptionStatus.ACTIVE;
      subscription.trialEnd = now;
      subscription.currentPeriodStart = now;
      subscription.currentPeriodEnd = this.addDays(now, this.getBillingDays());
      applyPlanConfig(subscription, PlanType.FREE);
      return subscriptionRepo.save(subscription);
    }

    const planType = resolvePlanType(subscription.planType);
    const isPaidPlan =
      planType === PlanType.STARTER ||
      planType === PlanType.PROFESSIONAL ||
      planType === PlanType.PRO_PLUS ||
      planType === PlanType.ENTERPRISE;

    if (
      isPaidPlan &&
      subscription.currentPeriodEnd &&
      subscription.currentPeriodEnd.getTime() < now.getTime() &&
      subscription.status === SubscriptionStatus.ACTIVE
    ) {
      subscription.status = SubscriptionStatus.EXPIRED;
      return subscriptionRepo.save(subscription);
    }

    if (
      planType === PlanType.FREE &&
      subscription.status === SubscriptionStatus.EXPIRED
    ) {
      subscription.status = SubscriptionStatus.ACTIVE;
      return subscriptionRepo.save(subscription);
    }

    return subscription;
  }

  private isWriteAllowed(subscription: Subscription): boolean {
    return (
      subscription.status === SubscriptionStatus.ACTIVE ||
      subscription.status === SubscriptionStatus.TRIALING
    );
  }

  private getSubscriptionModuleKey(
    module: QuotaModuleType,
  ): keyof SubscriptionModulesEnabled | null {
    switch (module) {
      case QuotaModuleType.PATIENTS:
        return 'patients';
      case QuotaModuleType.CONSULTATIONS:
        return 'consultations';
      case QuotaModuleType.HOSPITALIZATIONS:
      case QuotaModuleType.FOLLOWUPS:
        return 'hospitalizations';
      case QuotaModuleType.IA_CONSULTATIONS:
        return 'ia_consultations';
      case QuotaModuleType.IA_FOLLOWUPS:
        return 'ia_hospitalizations';
      default:
        return null;
    }
  }

  private isModuleEnabled(
    subscription: Subscription,
    module: QuotaModuleType,
  ): boolean {
    const moduleKey = this.getSubscriptionModuleKey(module);
    if (!moduleKey) {
      return true;
    }

    return (
      normalizeSubscriptionModulesEnabled(subscription.modulesEnabled)[
        moduleKey
      ] !== false
    );
  }

  private assertModuleEnabled(
    subscription: Subscription,
    module: QuotaModuleType,
    userId: number,
  ): void {
    if (this.isModuleEnabled(subscription, module)) {
      return;
    }

    this.emitQuotaExceededLog(userId, module, 0, 0, 'module_disabled');
    throw new ForbiddenException(SUBSCRIPTION_MODULE_DISABLED_MESSAGE);
  }

  private async getEffectiveLimit(
    userId: number,
    module: QuotaModuleType,
    subscription: Subscription,
    manager: DataSource['manager'],
  ): Promise<number> {
    // ✅ ON_PREMISE: les limites proviennent de la licence, jamais du plan SaaS.
    if (this.deploymentService && this.entitlementService) {
      if (await this.deploymentService.isOnPremise()) {
        const mapped = this.mapQuotaToEntitlementModule(module);
        if (!mapped) {
          // IA (gérée par EntitlementService / contrat IA) → illimité côté SaaS.
          return -1;
        }
        return this.entitlementService.getLimit(userId, mapped);
      }
    }

    if (subscription.status === SubscriptionStatus.TRIALING) {
      return -1;
    }

    const override = await manager.getRepository(QuotaOverride).findOne({
      where: { userId, module, isActive: true },
    });

    if (override) {
      if (!override.expiresAt || override.expiresAt.getTime() > Date.now()) {
        return override.overrideLimit;
      }
    }

    const config = getPlanConfig(subscription.planType);

    switch (module) {
      case QuotaModuleType.STAFF:
        return config.maxStaff;
      case QuotaModuleType.PATIENTS:
        return config.maxPatients;
      case QuotaModuleType.CONSULTATIONS:
        return config.maxMonthlyConsultations;
      case QuotaModuleType.HOSPITALIZATIONS:
        return config.maxActiveHospitalizations;
      case QuotaModuleType.FOLLOWUPS:
        return config.maxMonthlyFollowups;
      case QuotaModuleType.IA_CONSULTATIONS:
        return config.maxMonthlyIaConsultations;
      case QuotaModuleType.IA_FOLLOWUPS:
        return config.maxMonthlyIaFollowups;
      default:
        return -1;
    }
  }

  private mapQuotaToEntitlementModule(
    module: QuotaModuleType,
  ): EntitlementModule | null {
    switch (module) {
      case QuotaModuleType.STAFF:
        return EntitlementModule.STAFF;
      case QuotaModuleType.PATIENTS:
        return EntitlementModule.PATIENTS;
      case QuotaModuleType.CONSULTATIONS:
        return EntitlementModule.CONSULTATIONS;
      case QuotaModuleType.HOSPITALIZATIONS:
        return EntitlementModule.HOSPITALIZATIONS;
      case QuotaModuleType.FOLLOWUPS:
        return EntitlementModule.FOLLOWUPS;
      default:
        return null;
    }
  }

  /**
   * En ON_PREMISE, l'autorisation d'écriture provient de l'état de licence
   * (VALID/GRACE) et non de l'abonnement SaaS. En CLOUD, comportement inchangé.
   */
  private async isWriteAllowedForMode(
    userId: number,
    _subscription: Subscription,
  ): Promise<boolean> {
    if (!this.deploymentService || !this.entitlementService) {
      return true;
    }
    if (!(await this.deploymentService.isOnPremise())) {
      return true;
    }
    return this.entitlementService.isWriteAllowed(userId);
  }
}
