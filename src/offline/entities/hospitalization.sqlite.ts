// 📁 src/offline/entities/hospitalization.sqlite.ts
// Entités SQLite pour Hospitalization (mode offline)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { HospitalizationStatus, DischargeType } from '../../hospitalization/hospitalization.entity';
import { FollowUpType } from '../../hospitalization/hospitalization-followup.entity';

// ================================
// 🏥 Hospitalization SQLite
// ================================

@Entity('hospitalization_offline')
@Index('IDX_HOSPITALIZATION_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_HOSPITALIZATION_OFFLINE_DEPARTMENT', ['departmentId'])
@Index('IDX_HOSPITALIZATION_OFFLINE_STATUS', ['status'])
@Index('IDX_HOSPITALIZATION_OFFLINE_SYNC', ['syncStatus'])
export class HospitalizationOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'origin_consultation_id', nullable: true })
  originConsultationId?: string;

  @Column({ name: 'responsible_doctor_id' })
  responsibleDoctorId!: number;

  @Column({ name: 'department_id' })
  departmentId!: number;

  @Column({ name: 'admission_reason', type: 'text' })
  admissionReason!: string;

  @Column({ name: 'admission_date', type: 'datetime' })
  admissionDate!: Date;

  @Column({ name: 'discharge_date', type: 'datetime', nullable: true })
  dischargeDate?: Date;

  @Column({ type: 'varchar', length: 30, default: HospitalizationStatus.ADMITTED })
  status!: HospitalizationStatus;

  @Column({ name: 'discharge_type', type: 'varchar', length: 30, nullable: true })
  dischargeType?: DischargeType;

  @Column({ name: 'discharge_summary', type: 'text', nullable: true })
  dischargeSummary?: string;

  @Column({ name: 'bed_number', type: 'varchar', length: 20, nullable: true })
  bedNumber?: string;

  @Column({ name: 'room_number', type: 'varchar', length: 20, nullable: true })
  roomNumber?: string;

  @Column({ name: 'initial_diagnosis', type: 'text', nullable: true })
  initialDiagnosis?: string;

  @Column({ name: 'final_diagnosis', type: 'text', nullable: true })
  finalDiagnosis?: string;

  @Column({ name: 'treatment_plan', type: 'text', nullable: true })
  treatmentPlan?: string;

  @Column({ name: 'created_by_staff_id' })
  createdByStaffId!: number;

  // Métadonnées de synchronisation
  @Column({ name: 'sync_id', type: 'varchar', length: 36 })
  syncId!: string;

  @Column({ name: 'sync_status', type: 'varchar', length: 20, default: 'pending' })
  syncStatus!: 'pending' | 'synced' | 'failed' | 'conflict';

  @Column({ name: 'sync_attempts', type: 'int', default: 0 })
  syncAttempts!: number;

  @Column({ name: 'last_sync_error', type: 'text', nullable: true })
  lastSyncError?: string;

  @Column({ name: 'cloud_id', type: 'int', nullable: true })
  cloudId?: number;

  @Column({ name: 'is_local_creation', type: 'boolean', default: false })
  isLocalCreation!: boolean;

  @Column({ name: 'last_modified_at', type: 'bigint' })
  lastModifiedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 📋 HospitalizationFollowUp SQLite
// ================================

@Entity('hospitalization_followup_offline')
@Index('IDX_FOLLOWUP_OFFLINE_HOSPITALIZATION', ['hospitalizationId'])
@Index('IDX_FOLLOWUP_OFFLINE_STAFF', ['staffId'])
@Index('IDX_FOLLOWUP_OFFLINE_SYNC', ['syncStatus'])
export class HospitalizationFollowUpOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'hospitalization_id' })
  hospitalizationId!: string;

  @Column({ name: 'staff_id' })
  staffId!: number;

  @Column({ name: 'date_time', type: 'datetime', nullable: true })
  dateTime?: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  type?: FollowUpType;

  @Column({ type: 'text' })
  notes!: string;

  // Constantes vitales
  @Column({ type: 'real', nullable: true })
  temperature?: number;

  @Column({ name: 'blood_pressure', type: 'varchar', length: 20, nullable: true })
  bloodPressure?: string;

  @Column({ name: 'heart_rate', type: 'int', nullable: true })
  heartRate?: number;

  @Column({ name: 'respiratory_rate', type: 'int', nullable: true })
  respiratoryRate?: number;

  @Column({ name: 'oxygen_saturation', type: 'real', nullable: true })
  oxygenSaturation?: number;

  @Column({ name: 'glucose_level', type: 'real', nullable: true })
  glucoseLevel?: number;

  @Column({ name: 'pain_level', type: 'varchar', length: 50, nullable: true })
  painLevel?: string;

  // Administration de médicaments
  @Column({ name: 'medication_administered', type: 'text', nullable: true })
  medicationAdministered?: string;

  @Column({ name: 'care_provided', type: 'text', nullable: true })
  careProvided?: string;

  @Column({ name: 'patient_status', type: 'text', nullable: true })
  patientStatus?: string;

  @Column({ type: 'text', nullable: true })
  recommendations?: string;

  // Métadonnées de synchronisation
  @Column({ name: 'sync_id', type: 'varchar', length: 36 })
  syncId!: string;

  @Column({ name: 'sync_status', type: 'varchar', length: 20, default: 'pending' })
  syncStatus!: 'pending' | 'synced' | 'failed' | 'conflict';

  @Column({ name: 'sync_attempts', type: 'int', default: 0 })
  syncAttempts!: number;

  @Column({ name: 'last_sync_error', type: 'text', nullable: true })
  lastSyncError?: string;

  @Column({ name: 'cloud_id', type: 'int', nullable: true })
  cloudId?: number;

  @Column({ name: 'is_local_creation', type: 'boolean', default: false })
  isLocalCreation!: boolean;

  @Column({ name: 'last_modified_at', type: 'bigint' })
  lastModifiedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

