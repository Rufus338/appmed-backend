import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffRole } from './membership-role.entity';

export enum RoleChangeType {
  ASSIGN = 'ASSIGN',
  REVOKE = 'REVOKE',
  CHANGE = 'CHANGE',
}

export enum RoleChangeStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  CANCELLED = 'CANCELLED',
  EFFECTIVE = 'EFFECTIVE',
  FORCED = 'FORCED',
  REJECTED = 'REJECTED',
}

export enum RoleChangeRisk {
  NORMAL = 'NORMAL',
  SENSITIVE = 'SENSITIVE',
}

/**
 * 🔁 RoleChangeRequest — workflow des changements de rôle avec préavis.
 *
 * « On ne change pas un rôle du jour au lendemain » : la demande reste PENDING
 * jusqu'à `effectiveAt` (3 à 4 jours), puis est appliquée de façon atomique.
 * Exceptions immédiates : onboarding (aucun rôle courant) et sécurité
 * (compromission/départ) — tracées.
 */
@Entity('role_change_request')
@Index('IDX_RCR_STRUCTURE', ['structureId', 'status'])
@Index('IDX_RCR_MEMBERSHIP', ['membershipId'])
@Index('IDX_RCR_EFFECTIVE', ['status', 'effectiveAt'])
export class RoleChangeRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'structure_id' })
  structureId!: string;

  @Column({ type: 'uuid', name: 'membership_id' })
  membershipId!: string;

  @Column({ type: 'varchar', length: 20 })
  type!: RoleChangeType;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'current_role' })
  currentRole?: StaffRole;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'requested_role' })
  requestedRole?: StaffRole;

  @Column({ type: 'varchar', length: 20, default: RoleChangeRisk.NORMAL })
  risk!: RoleChangeRisk;

  @Column({ type: 'varchar', length: 20, default: RoleChangeStatus.PENDING })
  status!: RoleChangeStatus;

  @Column({ type: 'uuid', name: 'requested_by' })
  requestedBy!: string;

  @Column({ type: 'timestamp', name: 'requested_at' })
  requestedAt!: Date;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'timestamp', name: 'effective_at' })
  effectiveAt!: Date;

  @Column({ type: 'uuid', nullable: true, name: 'approved_by' })
  approvedBy?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'approved_at' })
  approvedAt?: Date;

  @Column({ type: 'uuid', nullable: true, name: 'cancelled_by' })
  cancelledBy?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'cancelled_at' })
  cancelledAt?: Date;

  @Column({ type: 'text', nullable: true, name: 'cancel_reason' })
  cancelReason?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'applied_at' })
  appliedAt?: Date;

  @Column({ type: 'boolean', default: false, name: 'is_security' })
  isSecurity!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
