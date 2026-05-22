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
  ClinicalFactCategory,
  ClinicalFactPermanence,
  ClinicalFactSourceType,
  ClinicalFactStatus,
  ClinicalFactConfidenceLevel,
} from '../enums/clinical-context.enums';

@Entity('patient_clinical_fact')
@Index('IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_CATEGORY_CREATED', [
  'tenantId',
  'patientId',
  'category',
  'createdAt',
])
@Index('IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_STATUS_CREATED', [
  'tenantId',
  'patientId',
  'status',
  'createdAt',
])
@Index('IDX_PATIENT_CLINICAL_FACT_TENANT_NORMALIZED_STATUS', [
  'tenantId',
  'normalizedKey',
  'status',
])
@Index('IDX_PATIENT_CLINICAL_FACT_SOURCE', ['sourceType', 'sourceId'])
@Index('IDX_PATIENT_CLINICAL_FACT_DEPARTMENT', ['departmentId'])
@Index('IDX_PATIENT_CLINICAL_FACT_VERSION_GROUP', ['versionGroupId'])
export class PatientClinicalFact {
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
    enum: ClinicalFactCategory,
  })
  category!: ClinicalFactCategory;

  @Column({ type: 'varchar', length: 120, nullable: true })
  subcategory?: string | null;

  @Column({ type: 'varchar', length: 255 })
  label!: string;

  @Column({ type: 'varchar', length: 255 })
  normalizedKey!: string;

  @Column({
    type: 'enum',
    enum: ClinicalFactConfidenceLevel,
    default: ClinicalFactConfidenceLevel.LEGACY_IMPORTED,
  })
  confidenceLevel!: ClinicalFactConfidenceLevel;

  @Column({
    type: 'enum',
    enum: ClinicalFactStatus,
    default: ClinicalFactStatus.PENDING_REVIEW,
  })
  status!: ClinicalFactStatus;

  @Column({
    type: 'enum',
    enum: ClinicalFactPermanence,
    default: ClinicalFactPermanence.PERMANENT,
  })
  permanence!: ClinicalFactPermanence;

  @Column({ type: 'varchar', length: 32, nullable: true })
  severity?: string | null;

  @Column({
    type: 'enum',
    enum: ClinicalCriticalityLevel,
    default: ClinicalCriticalityLevel.UNKNOWN,
  })
  criticality!: ClinicalCriticalityLevel;

  @Column({ type: 'date', nullable: true })
  onsetDate?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt?: Date | null;

  @Column({
    type: 'enum',
    enum: ClinicalFactSourceType,
  })
  sourceType!: ClinicalFactSourceType;

  @Column({ type: 'varchar', length: 128 })
  sourceId!: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string | null;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'confirmedByMembershipId' })
  confirmedByMembership?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'confirmedByMembershipId', nullable: true })
  confirmedByMembershipId?: string | null;

  @Column({ type: 'timestamp', name: 'reviewedAt', nullable: true })
  reviewedAt?: Date | null;

  @Column({ type: 'uuid', name: 'versionGroupId', nullable: true })
  versionGroupId?: string | null;

  @ManyToOne(() => PatientClinicalFact, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supersedesFactId' })
  supersedesFact?: PatientClinicalFact | null;

  @Column({ type: 'int', name: 'supersedesFactId', nullable: true })
  supersedesFactId?: number | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any> | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;
}
