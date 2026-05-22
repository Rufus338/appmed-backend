// src/clinical-context/entities/clinical-context-access-log.entity.ts
import { Entity } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { Column } from 'typeorm';

/**
 * Entity representing an immutable access log for clinical context reads.
 * Used for medico‑legal traceability. Each entry is appended only.
 */
@Entity({ name: 'clinical_context_access_logs' })
export class ClinicalContextAccessLog extends BaseEntity {
  @Column({ type: 'uuid', nullable: false })
  tenantId!: string;

  @Column({ type: 'uuid', nullable: false })
  userId!: string;

  @Column({ type: 'uuid', nullable: false })
  patientId!: string;

  @Column({ type: 'varchar', nullable: false })
  sourceType!: string; // e.g., 'CONSULTATION', 'HOSPITALIZATION', 'MOBILE', etc.

  @Column({ type: 'varchar', nullable: false })
  contextVersion!: string; // version hash from the backend payload

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  accessedAt!: Date;

  // Forensic fields added by ForensicAuditService (hash chain)
  @Column({ type: 'varchar', nullable: true })
  previousHash: string | null = null;

  @Column({ type: 'varchar', nullable: true })
  currentHash: string | null = null;

  @Column({ type: 'varchar', nullable: true })
  signature: string | null = null;

  @Column({ type: 'varchar', nullable: false })
  chainId!: string;

  @Column({ type: 'boolean', default: false })
  isChainStart: boolean = false;

  @Column({ type: 'bigint', generated: 'increment', primary: true })
  sequenceNumber!: string;
}
