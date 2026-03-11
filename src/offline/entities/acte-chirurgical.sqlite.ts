// 📁 src/offline/entities/acte-chirurgical.sqlite.ts
// Entités SQLite pour ActeChirurgical et autres entités Phase 3

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

// ================================
// 🔪 ActeChirurgical SQLite
// ================================

@Entity('acte_chirurgical_offline')
@Index('IDX_ACTE_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_ACTE_OFFLINE_USER', ['userId'])
@Index('IDX_ACTE_OFFLINE_DATE', ['dateOperation'])
@Index('IDX_ACTE_OFFLINE_SYNC', ['syncStatus'])
export class ActeChirurgicalOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: string;

  @Column({ name: 'date_operation', type: 'datetime' })
  dateOperation!: Date;

  @Column({ type: 'text' })
  indication!: string;

  @Column({ name: 'diagnostic_pre_op', type: 'text' })
  diagnosticPreOp!: string;

  @Column({ name: 'type_intervention', type: 'text' })
  typeIntervention!: string;

  @Column({ type: 'text' })
  deroulement!: string;

  @Column({ type: 'text' })
  constats!: string;

  @Column({ name: 'actes_poses', type: 'text' })
  actesPoses!: string;

  @Column({ name: 'surveillance_post_op', type: 'text' })
  surveillancePostOp!: string;

  @Column({ name: 'chirurgien_principal', type: 'varchar', length: 255 })
  chirurgienPrincipal!: string;

  @Column({ name: 'chirurgien_id', nullable: true })
  chirurgienId?: number;

  /** Assistants stockés en JSON */
  @Column({ type: 'text', nullable: true })
  assistants?: string;

  /** Anesthésistes stockés en JSON */
  @Column({ type: 'text', nullable: true })
  anesthesistes?: string;

  /** Infirmiers stockés en JSON */
  @Column({ type: 'text', nullable: true })
  infirmiers?: string;

  @Column({ name: 'duree_minutes', type: 'int', nullable: true })
  dureeMinutes?: number;

  @Column({ name: 'type_anesthesie', type: 'varchar', length: 100, nullable: true })
  typeAnesthesie?: string;

  @Column({ type: 'text', nullable: true })
  complications?: string;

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
// 📋 WaitingQueue SQLite (Cache)
// ================================

@Entity('waiting_queue_cache')
@Index('IDX_WAITING_CACHE_USER', ['userId'])
@Index('IDX_WAITING_CACHE_DEPARTMENT', ['departmentId'])
export class WaitingQueueCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'department_id', nullable: true })
  departmentId?: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'patient_name', type: 'varchar', length: 150 })
  patientName!: string;

  @Column({ name: 'queue_number', type: 'int' })
  queueNumber!: number;

  @Column({ type: 'varchar', length: 30 })
  status!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  priority?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ name: 'arrival_time', type: 'datetime' })
  arrivalTime!: Date;

  @Column({ name: 'called_time', type: 'datetime', nullable: true })
  calledTime?: Date;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 📆 Appointment SQLite (Cache)
// ================================

@Entity('appointment_cache')
@Index('IDX_APPOINTMENT_CACHE_USER', ['userId'])
@Index('IDX_APPOINTMENT_CACHE_PATIENT', ['patientId'])
@Index('IDX_APPOINTMENT_CACHE_DATE', ['appointmentDate'])
export class AppointmentCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'patient_name', type: 'varchar', length: 150 })
  patientName!: string;

  @Column({ name: 'staff_id', nullable: true })
  staffId?: number;

  @Column({ name: 'staff_name', type: 'varchar', length: 100, nullable: true })
  staffName?: string;

  @Column({ name: 'department_id', nullable: true })
  departmentId?: number;

  @Column({ name: 'department_name', type: 'varchar', length: 100, nullable: true })
  departmentName?: string;

  @Column({ name: 'appointment_date', type: 'datetime' })
  appointmentDate!: Date;

  @Column({ type: 'varchar', length: 30 })
  status!: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

