import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Department } from '../../department/department.entity';
import { Patient } from '../../patient/patient.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { User } from '../../user/user.entity';
import { EncounterType } from '../enums/clinical-context.enums';

@Entity('encounter_context_snapshot')
@Index('IDX_ENCOUNTER_CONTEXT_SNAPSHOT_TENANT_PATIENT_CREATED', [
  'tenantId',
  'patientId',
  'createdAt',
])
@Index('IDX_ENCOUNTER_CONTEXT_SNAPSHOT_ENCOUNTER', [
  'encounterType',
  'encounterId',
  'generatedAt',
])
@Index('IDX_ENCOUNTER_CONTEXT_SNAPSHOT_DEPARTMENT', ['departmentId'])
@Index('IDX_ENCOUNTER_CONTEXT_SNAPSHOT_CONTEXT_VERSION', ['contextVersion'])
export class EncounterContextSnapshot {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;

  @Column({ type: 'int', name: 'patientId' })
  patientId!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant!: User;

  @Column({ type: 'int', name: 'tenantId' })
  tenantId!: number;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'departmentId' })
  department?: Department | null;

  @Column({ type: 'int', name: 'departmentId', nullable: true })
  departmentId?: number | null;

  @Column({
    type: 'enum',
    enum: EncounterType,
  })
  encounterType!: EncounterType;

  @Column({ type: 'int' })
  encounterId!: number;

  @Column({ type: 'jsonb' })
  snapshotJson!: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  acceptedItems?: Record<string, any>[] | null;

  @Column({ type: 'jsonb', nullable: true })
  rejectedItems?: Record<string, any>[] | null;

  @Column({ type: 'timestamp' })
  generatedAt!: Date;

  @Column({ type: 'varchar', length: 64, name: 'contextVersion', default: '' })
  contextVersion!: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;
}
