// 📁 src/offline/entities/nurse.sqlite.ts
// Entités SQLite pour le module Nurse (mode offline)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import {
  ObservationParameterType,
  ObservationSeverity,
} from '../../nurse/nurse-observation.entity';
import {
  NurseActionType,
  NurseActionStatus,
  NurseActionPriority,
} from '../../nurse/nurse-action.entity';
import { MedicationAdministrationStatus } from '../../nurse/nurse-medication-administration.entity';

// ================================
// 🩺 NurseObservation SQLite
// ================================

@Entity('nurse_observation_offline')
@Index('IDX_NURSE_OBS_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_NURSE_OBS_OFFLINE_NURSE', ['nurseId'])
@Index('IDX_NURSE_OBS_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_NURSE_OBS_OFFLINE_DATE', ['dateTime'])
export class NurseObservationOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'nurse_id' })
  nurseId!: number;

  @Column({ type: 'varchar', length: 50 })
  parametre!: ObservationParameterType;

  @Column({ type: 'varchar', length: 100 })
  valeur!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unite?: string;

  @Column({ name: 'date_time', type: 'datetime' })
  dateTime!: Date;

  @Column({ name: 'is_abnormal', type: 'boolean', default: false })
  isAbnormal!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  severity?: ObservationSeverity;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ name: 'valeur_min', type: 'varchar', length: 50, nullable: true })
  valeurMin?: string;

  @Column({ name: 'valeur_max', type: 'varchar', length: 50, nullable: true })
  valeurMax?: string;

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
// 💉 NurseAction SQLite
// ================================

@Entity('nurse_action_offline')
@Index('IDX_NURSE_ACTION_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_NURSE_ACTION_OFFLINE_STAFF', ['staffId'])
@Index('IDX_NURSE_ACTION_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_NURSE_ACTION_OFFLINE_DATE', ['dateTime'])
export class NurseActionOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'staff_id' })
  staffId!: number;

  @Column({ name: 'type_action', type: 'varchar', length: 50 })
  typeAction!: NurseActionType;

  @Column({ type: 'varchar', length: 20, default: NurseActionStatus.PENDING })
  statut!: NurseActionStatus;

  @Column({ type: 'varchar', length: 20, default: NurseActionPriority.NORMAL })
  priority!: NurseActionPriority;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'date_time', type: 'datetime' })
  dateTime!: Date;

  @Column({ name: 'date_completed', type: 'datetime', nullable: true })
  dateCompleted?: Date;

  @Column({ name: 'duree_minutes', type: 'int', nullable: true })
  dureeMinutes?: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'text', nullable: true })
  materiel?: string;

  @Column({ type: 'text', nullable: true })
  resultat?: string;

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
// 💊 NurseMedicationAdministration SQLite
// ================================

@Entity('nurse_medication_administration_offline')
@Index('IDX_NURSE_MED_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_NURSE_MED_OFFLINE_NURSE', ['nurseId'])
@Index('IDX_NURSE_MED_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_NURSE_MED_OFFLINE_DATE', ['heureAdministration'])
export class NurseMedicationAdministrationOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'nurse_id' })
  nurseId!: number;

  @Column({ name: 'ordonnance_id', nullable: true })
  ordonnanceId?: string;

  @Column({ name: 'medication_name', type: 'varchar', length: 255 })
  medicationName!: string;

  @Column({ name: 'dose_donnee', type: 'varchar', length: 100 })
  doseDonnee!: string;

  @Column({ name: 'heure_administration', type: 'datetime' })
  heureAdministration!: Date;

  @Column({ name: 'heure_prescrite', type: 'datetime', nullable: true })
  heurePrescrite?: Date;

  @Column({ type: 'varchar', length: 30, default: MedicationAdministrationStatus.ADMINISTERED })
  statut!: MedicationAdministrationStatus;

  @Column({ type: 'text', nullable: true })
  remarque?: string;

  @Column({ name: 'voie_administration', type: 'varchar', length: 50, nullable: true })
  voieAdministration?: string;

  @Column({ name: 'lot_medicament', type: 'varchar', length: 100, nullable: true })
  lotMedicament?: string;

  @Column({ name: 'date_peremption', type: 'date', nullable: true })
  datePeremption?: Date;

  @Column({ name: 'raisons_refus', type: 'text', nullable: true })
  raisonsRefus?: string;

  @Column({ name: 'effets_secondaires', type: 'text', nullable: true })
  effetsSecondaires?: string;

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

