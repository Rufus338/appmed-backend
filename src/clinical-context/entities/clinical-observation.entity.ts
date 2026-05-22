import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Department } from '../../department/department.entity';
import { Patient } from '../../patient/patient.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { User } from '../../user/user.entity';
import {
  ClinicalCriticalityLevel,
  EncounterType,
  ObservationSourceType,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';

@Entity('clinical_observation')
@Index('IDX_CLINICAL_OBSERVATION_TENANT_PATIENT_TYPE_RECORDED', [
  'tenantId',
  'patientId',
  'observationType',
  'recordedAt',
])
@Index('IDX_CLINICAL_OBSERVATION_ENCOUNTER', [
  'encounterType',
  'encounterId',
  'recordedAt',
])
@Index('IDX_CLINICAL_OBSERVATION_SOURCE', [
  'sourceType',
  'sourceId',
  'observationType',
])
@Index('IDX_CLINICAL_OBSERVATION_VALIDATION', ['validationStatus'])
@Index('IDX_CLINICAL_OBSERVATION_DEPARTMENT', ['departmentId'])
export class ClinicalObservation {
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

  @Column({
    type: 'enum',
    enum: ObservationType,
  })
  observationType!: ObservationType;

  @Column({ type: 'jsonb' })
  payload!: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ObservationSourceType,
  })
  sourceType!: ObservationSourceType;

  @Column({ type: 'varchar', length: 128 })
  sourceId!: string;

  @Column({ type: 'timestamp', name: 'recordedAt' })
  recordedAt!: Date;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'authorMembershipId' })
  authorMembership?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'authorMembershipId', nullable: true })
  authorMembershipId?: string | null;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'confirmedByMembershipId' })
  confirmedByMembership?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'confirmedByMembershipId', nullable: true })
  confirmedByMembershipId?: string | null;

  @Column({
    type: 'enum',
    enum: ObservationValidationStatus,
    default: ObservationValidationStatus.PROVISIONAL,
  })
  validationStatus!: ObservationValidationStatus;

  @ManyToOne(() => ClinicalObservation, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'supersedesObservationId' })
  supersedesObservation?: ClinicalObservation | null;

  @Column({ type: 'int', name: 'supersedesObservationId', nullable: true })
  supersedesObservationId?: number | null;

  @Column({
    type: 'enum',
    enum: ClinicalCriticalityLevel,
    default: ClinicalCriticalityLevel.UNKNOWN,
  })
  criticality!: ClinicalCriticalityLevel;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any> | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  payloadHash?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;
}
