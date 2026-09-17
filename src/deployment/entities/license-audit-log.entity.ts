// src/deployment/entities/license-audit-log.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum LicenseAuditEvent {
  INSTALLED = 'INSTALLED',
  ACTIVATED = 'ACTIVATED',
  VERIFICATION_OK = 'VERIFICATION_OK',
  VERIFICATION_FAILED = 'VERIFICATION_FAILED',
  SIGNATURE_INVALID = 'SIGNATURE_INVALID',
  FINGERPRINT_MISMATCH = 'FINGERPRINT_MISMATCH',
  GENERATION_ROLLBACK = 'GENERATION_ROLLBACK',
  CLOCK_ANOMALY = 'CLOCK_ANOMALY',
  ENTER_GRACE = 'ENTER_GRACE',
  ENTER_READ_ONLY = 'ENTER_READ_ONLY',
  RENEWED = 'RENEWED',
  REVOKED = 'REVOKED',
  HEARTBEAT_OK = 'HEARTBEAT_OK',
  HEARTBEAT_FAILED = 'HEARTBEAT_FAILED',
  AI_DENIED = 'AI_DENIED',
}

@Entity('license_audit_log')
@Index('IDX_LICENSE_AUDIT_EVENT', ['event'])
@Index('IDX_LICENSE_AUDIT_LICENSE', ['licenseId'])
@Index('IDX_LICENSE_AUDIT_CREATED', ['createdAt'])
export class LicenseAuditLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'event', type: 'varchar', length: 40 })
  event!: LicenseAuditEvent;

  @Column({
    name: 'license_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  licenseId?: string | null;

  @Column({ name: 'actor', type: 'varchar', length: 150, nullable: true })
  actor?: string | null;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip?: string | null;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
