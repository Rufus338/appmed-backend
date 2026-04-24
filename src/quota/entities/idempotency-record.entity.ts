/**
 * IDEMPOTENCY RECORD
 *
 * Prevents duplicate resource creation caused by network retries.
 *
 * Rule:
 *   - Callers pass a unique `idempotencyKey` (e.g. UUID v4 generated client-side).
 *   - If a record with (userId, idempotencyKey, module) already exists → the original
 *     request already succeeded; return 409 CONFLICT so the caller knows to skip retry.
 *   - Records expire after TTL_HOURS (default 24h) and are periodically cleaned up.
 *
 * Lifecycle:
 *   1. INSERT with status=PROCESSING (within the executeWithQuota transaction)
 *   2. Transaction COMMIT → status becomes COMPLETED (updated in same transaction)
 *   3. On rollback → INSERT is undone automatically (no orphan records)
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { QuotaModuleType } from '../quota.types';

export enum IdempotencyStatus {
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
}

@Entity('idempotency_records')
@Index(
  'IDX_IDEMPOTENCY_USER_KEY_MODULE',
  ['userId', 'idempotencyKey', 'module'],
  {
    unique: true,
  },
)
@Index('IDX_IDEMPOTENCY_EXPIRES_AT', ['expiresAt'])
export class IdempotencyRecord {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  /** Client-generated UUID to identify this exact request */
  @Column({ name: 'idempotency_key', type: 'varchar', length: 128 })
  idempotencyKey!: string;

  @Column({ type: 'enum', enum: QuotaModuleType })
  module!: QuotaModuleType;

  @Column({
    type: 'enum',
    enum: IdempotencyStatus,
    default: IdempotencyStatus.PROCESSING,
  })
  status!: IdempotencyStatus;

  /** TTL: automatically cleaned up after this date */
  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt!: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
