import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type BreakGlassReason =
  | 'LIFE_THREATENING_EMERGENCY'
  | 'INTER_DEPARTMENT_CONSULTATION'
  | 'GUARD_PHYSICIAN_HANDOFF'
  | 'SURGICAL_EMERGENCY'
  | 'LEGAL_REQUIREMENT'
  | 'COMPLIANCE_AUDIT';

/**
 * Break Glass Session Entity
 *
 * Stores emergency access sessions for clinical data.
 * Used when physicians need exceptional access outside normal authorization.
 *
 * Every access through a break glass session is forensically logged.
 */
@Entity('break_glass_sessions')
@Index(['tenantId', 'patientId', 'expiresAt'])
@Index(['userId', 'tenantId'])
@Index(['expiresAt'])
export class BreakGlassSessionEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  userId!: string;

  @Column('uuid')
  tenantId!: string;

  @Column('bigint')
  patientId!: number;

  @Column({
    type: 'enum',
    enum: [
      'LIFE_THREATENING_EMERGENCY',
      'INTER_DEPARTMENT_CONSULTATION',
      'GUARD_PHYSICIAN_HANDOFF',
      'SURGICAL_EMERGENCY',
      'LEGAL_REQUIREMENT',
      'COMPLIANCE_AUDIT',
    ],
  })
  reason!: BreakGlassReason;

  @Column('text')
  justification!: string;

  @Column('uuid', { nullable: true })
  authorizedBy?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column('timestamp', { nullable: false })
  expiresAt!: Date;

  @Column('timestamp', { nullable: true })
  revokedAt?: Date;

  /**
   * Forensic log of all records accessed during this session
   * Stored as JSONB for efficient querying
   */
  @Column('jsonb', { default: '[]' })
  accessedRecords!: Array<{
    timestamp: Date;
    fieldAccessed: string;
    dataRetrieved: boolean;
  }>;

  /**
   * Whether session is active (not expired and not revoked)
   */
  @Column('boolean', { default: true })
  isActive!: boolean;
}
