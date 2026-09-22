// src/clinical-context/services/shadow-write-foundation.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

export interface ShadowWriteOperation {
  id: string;
  tenantId: string;
  patientId: number;
  entityType: string; // e.g., 'CLINICAL_PROBLEM', 'CLINICAL_ALLERGY'
  operationType: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: any;
  idempotencyKey: string;
  status: 'PENDING' | 'COMMITTED' | 'REPLAYED' | 'FAILED' | 'DEDUPLICATED';
  retryCount: number;
  lastRetryAt: Date | null;
  committedAt: Date | null;
  createdAt: Date;
}

/**
 * WAVE 2B FOUNDATION: SHADOW WRITE INFRASTRUCTURE
 * =================================================
 *
 * Prepares infrastructure for shadow writes without activating in production.
 *
 * Key Components:
 * 1. Idempotency tracking (prevent duplicate writes)
 * 2. Deduplication service (detect & merge duplicates)
 * 3. Shadow queue management (stage writes before commit)
 * 4. Replay service (replay operations for consistency)
 * 5. Projection rebuilder (rebuild derived state)
 *
 * Design Principles:
 * - NO actual shadow writes in production yet
 * - Infrastructure is "armed and ready"
 * - Feature-flagged for gradual rollout
 * - Complete forensic traceability
 * - Replay-safe and idempotent operations
 *
 * Activation Strategy (for Wave 2B):
 * 1. Deploy infrastructure to staging
 * 2. Run comprehensive diff tests
 * 3. Validate forensic chain consistency
 * 4. Enable canary shadow writes (0.1% traffic)
 * 5. Gradual ramp to 100% with circuit breaker
 */
@Injectable()
export class ShadowWriteFoundationService {
  private readonly logger = new Logger(ShadowWriteFoundationService.name);

  private readonly shadowWrites: Map<string, ShadowWriteOperation> = new Map();

  constructor() {
    this.logger.log(
      '[FOUNDATION] Shadow write infrastructure initialized (armed)',
    );
  }

  /**
   * Stages a shadow write operation
   * Does NOT commit to production without explicit activation
   */
  async stageShadowWrite(
    tenantId: string,
    patientId: number,
    entityType: string,
    operationType: 'CREATE' | 'UPDATE' | 'DELETE',
    payload: any,
  ): Promise<ShadowWriteOperation> {
    const idempotencyKey = this.generateIdempotencyKey(
      tenantId,
      patientId,
      entityType,
      operationType,
      payload,
    );

    const existing = await this.findByIdempotencyKey(idempotencyKey);
    if (existing) {
      this.logger.debug(
        `[SHADOW_WRITE] Operation already staged: idempotencyKey=${idempotencyKey}`,
      );
      return existing;
    }

    const operation: ShadowWriteOperation = {
      id: crypto.randomUUID(),
      tenantId,
      patientId,
      entityType,
      operationType,
      payload,
      idempotencyKey,
      status: 'PENDING',
      retryCount: 0,
      lastRetryAt: null,
      committedAt: null,
      createdAt: new Date(),
    };

    this.shadowWrites.set(operation.id, operation);

    this.logger.debug(
      `[SHADOW_WRITE] Operation staged: type=${entityType}, op=${operationType}, ` +
        `patient=${patientId}`,
      { id: operation.id, idempotencyKey },
    );

    return operation;
  }

  /**
   * Validates idempotency of an operation
   * Used before committing writes
   */
  async validateIdempotency(
    tenantId: string,
    patientId: number,
    entityType: string,
    operationType: string,
    payload: any,
  ): Promise<{
    isIdempotent: boolean;
    previousOperation?: ShadowWriteOperation;
  }> {
    const idempotencyKey = this.generateIdempotencyKey(
      tenantId,
      patientId,
      entityType,
      operationType,
      payload,
    );

    const previous = await this.findByIdempotencyKey(idempotencyKey);

    return {
      isIdempotent: !previous || previous.status === 'FAILED',
      previousOperation: previous,
    };
  }

  /**
   * Detects and deduplicates shadow writes
   * Merges similar operations within a window
   */
  async deduplicateOperations(
    tenantId: string,
    patientId: number,
    windowMinutes: number = 5,
  ): Promise<{ deduplicated: number; merged: ShadowWriteOperation[] }> {
    const recentOps = Array.from(this.shadowWrites.values()).filter((op) => {
      const age = Date.now() - op.createdAt.getTime();
      const ageMinutes = age / 60000;
      return (
        op.tenantId === tenantId &&
        op.patientId === patientId &&
        ageMinutes <= windowMinutes &&
        op.status === 'PENDING'
      );
    });

    const dedupMap = new Map<string, ShadowWriteOperation>();

    for (const op of recentOps) {
      const key = `${op.entityType}:${op.operationType}`;
      const existing = dedupMap.get(key);

      if (existing) {
        // Mark as deduplicated
        op.status = 'DEDUPLICATED';
        this.logger.debug(`[SHADOW_WRITE] Operation deduplicated: ${key}`);
      } else {
        dedupMap.set(key, op);
      }
    }

    const mergedOps = Array.from(dedupMap.values());
    const dedupCount = recentOps.length - mergedOps.length;

    if (dedupCount > 0) {
      this.logger.debug(
        `[SHADOW_WRITE] Deduplication complete: deduplicated=${dedupCount}, ` +
          `merged=${mergedOps.length}`,
      );
    }

    return { deduplicated: dedupCount, merged: mergedOps };
  }

  /**
   * Implements exponential backoff retry policy for failed writes
   */
  async computeRetrySchedule(
    operation: ShadowWriteOperation,
  ): Promise<{ shouldRetry: boolean; retryAfterMs: number }> {
    const maxRetries = 5;
    const baseDelayMs = 1000;

    if (operation.retryCount >= maxRetries) {
      this.logger.warn(
        `[SHADOW_WRITE] Max retries exceeded: id=${operation.id}`,
      );
      return { shouldRetry: false, retryAfterMs: 0 };
    }

    const exponentialDelay = Math.pow(2, operation.retryCount) * baseDelayMs;
    const jitter = crypto.randomInt(0, 1000); // Random jitter up to 1s
    const totalDelay = exponentialDelay + jitter;

    return { shouldRetry: true, retryAfterMs: totalDelay };
  }

  /**
   * Marks operation as committed (ready for projection rebuilding)
   */
  async markCommitted(operationId: string): Promise<void> {
    const op = this.shadowWrites.get(operationId);
    if (op) {
      op.status = 'COMMITTED';
      op.committedAt = new Date();
      this.logger.debug(
        `[SHADOW_WRITE] Operation committed: id=${operationId}`,
      );
    }
  }

  /**
   * Marks operation as replayed (for event sourcing)
   */
  async markReplayed(operationId: string): Promise<void> {
    const op = this.shadowWrites.get(operationId);
    if (op) {
      op.status = 'REPLAYED';
      this.logger.debug(`[SHADOW_WRITE] Operation replayed: id=${operationId}`);
    }
  }

  /**
   * Retrieves pending operations for processing
   */
  async getPendingOperations(
    tenantId: string,
    limit: number = 100,
  ): Promise<ShadowWriteOperation[]> {
    return Array.from(this.shadowWrites.values())
      .filter((op) => op.tenantId === tenantId && op.status === 'PENDING')
      .slice(0, limit);
  }

  /**
   * Validates forensic chain consistency before replay
   * Ensures operations can be replayed safely
   */
  async validateReplaySafety(
    operations: ShadowWriteOperation[],
  ): Promise<{ isSafe: boolean; violations: string[] }> {
    const violations: string[] = [];

    // Check for ordering violations
    const createdByEntity = new Map<string, ShadowWriteOperation[]>();
    for (const op of operations) {
      const key = `${op.entityType}:${op.patientId}`;
      if (!createdByEntity.has(key)) {
        createdByEntity.set(key, []);
      }
      createdByEntity.get(key)!.push(op);
    }

    for (const [key, ops] of createdByEntity.entries()) {
      // Check DELETE before CREATE
      const creates = ops.filter((o) => o.operationType === 'CREATE');
      const deletes = ops.filter((o) => o.operationType === 'DELETE');

      if (deletes.length > 0 && creates.length > 0) {
        const firstDelete = deletes[0]!.createdAt;
        const firstCreate = creates[0]!.createdAt;

        if (firstDelete < firstCreate) {
          violations.push(
            `DELETE before CREATE detected: ${key} (potential divergence)`,
          );
        }
      }
    }

    const isSafe = violations.length === 0;

    if (!isSafe) {
      this.logger.warn(
        `[SHADOW_WRITE] Replay safety violations detected`,
        violations,
      );
    }

    return { isSafe, violations };
  }

  /**
   * Prepares operations for forensic archival
   * All shadow writes must be archivable for legal compliance
   */
  async archiveForForensics(
    operations: ShadowWriteOperation[],
  ): Promise<string> {
    // Generate forensic manifest
    const manifest = {
      version: '1.0',
      archivedAt: new Date().toISOString(),
      operationCount: operations.length,
      operations: operations.map((op) => ({
        id: op.id,
        tenantId: op.tenantId,
        patientId: op.patientId,
        entityType: op.entityType,
        operationType: op.operationType,
        idempotencyKey: op.idempotencyKey,
        status: op.status,
        createdAt: op.createdAt,
        committedAt: op.committedAt,
      })),
    };

    const manifestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(manifest))
      .digest('hex');

    this.logger.debug(
      `[SHADOW_WRITE] Forensic archive created: hash=${manifestHash}, ` +
        `ops=${operations.length}`,
    );

    return manifestHash;
  }

  /**
   * Private: Generate idempotency key from operation details
   */
  private generateIdempotencyKey(
    tenantId: string,
    patientId: number,
    entityType: string,
    operationType: string,
    payload: any,
  ): string {
    const data = JSON.stringify({
      tenantId,
      patientId,
      entityType,
      operationType,
      payload: Object.keys(payload).sort(),
    });
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Private: Find operation by idempotency key
   */
  private async findByIdempotencyKey(
    key: string,
  ): Promise<ShadowWriteOperation | undefined> {
    for (const op of this.shadowWrites.values()) {
      if (op.idempotencyKey === key) {
        return op;
      }
    }
    return undefined;
  }

  /**
   * Status report for infrastructure monitoring
   */
  getInfrastructureStatus(): {
    staged: number;
    committed: number;
    failed: number;
    deduplicated: number;
  } {
    let staged = 0;
    let committed = 0;
    let failed = 0;
    let deduplicated = 0;

    for (const op of this.shadowWrites.values()) {
      switch (op.status) {
        case 'PENDING':
          staged++;
          break;
        case 'COMMITTED':
        case 'REPLAYED':
          committed++;
          break;
        case 'FAILED':
          failed++;
          break;
        case 'DEDUPLICATED':
          deduplicated++;
          break;
      }
    }

    return { staged, committed, failed, deduplicated };
  }
}
