// 📁 src/offline/entities/patient.sqlite.ts
// Entité SQLite pour Patient (mode offline)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Gender, BloodType, PatientStatus } from '../../patient/patient.entity';

/**
 * 👤 Patient SQLite (Mode Offline)
 * 
 * Version simplifiée de l'entité Patient pour le stockage local SQLite.
 * Contient uniquement les champs essentiels pour le fonctionnement offline.
 */
@Entity('patient_offline')
@Index('IDX_PATIENT_OFFLINE_USER', ['userId'])
@Index('IDX_PATIENT_OFFLINE_LAST_NAME', ['lastName'])
@Index('IDX_PATIENT_OFFLINE_SYNC', ['syncStatus'])
export class PatientOffline {
  /** ID original de PostgreSQL (ou ID local si créé offline) */
  @PrimaryColumn()
  id!: string; // UUID ou string pour gérer les IDs temporaires

  /** ID de la structure (tenant) */
  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'first_name' })
  firstName!: string;

  @Column({ name: 'last_name' })
  lastName!: string;

  @Column({ name: 'date_of_birth', type: 'date' })
  dateOfBirth!: Date;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gender?: Gender;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone?: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  email?: string;

  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  profession?: string;

  @Column({ name: 'blood_type', type: 'varchar', length: 10, nullable: true })
  bloodType?: BloodType;

  @Column({ type: 'varchar', length: 20, default: PatientStatus.ACTIVE })
  status!: PatientStatus;

  /** Antécédents médicaux */
  @Column({ name: 'antecedents_medicaux', type: 'text', nullable: true })
  antecedentsMedicaux?: string;

  @Column({ name: 'antecedents_chirurgicaux', type: 'text', nullable: true })
  antecedentsChirurgicaux?: string;

  @Column({ name: 'antecedents_familiaux', type: 'text', nullable: true })
  antecedentsFamiliaux?: string;

  @Column({ type: 'text', nullable: true })
  allergies?: string;

  /** Contact d'urgence */
  @Column({ name: 'emergency_contact_name', type: 'varchar', length: 100, nullable: true })
  emergencyContactName?: string;

  @Column({ name: 'emergency_contact_phone', type: 'varchar', length: 20, nullable: true })
  emergencyContactPhone?: string;

  @Column({ name: 'emergency_contact_relationship', type: 'varchar', length: 50, nullable: true })
  emergencyContactRelationship?: string;

  /** Notes supplémentaires */
  @Column({ type: 'text', nullable: true })
  notes?: string;

  /** Métadonnées de synchronisation */
  @Column({ name: 'sync_id', type: 'varchar', length: 36 })
  syncId!: string; // UUID pour idempotence

  @Column({ name: 'sync_status', type: 'varchar', length: 20, default: 'pending' })
  syncStatus!: 'pending' | 'synced' | 'failed' | 'conflict';

  @Column({ name: 'sync_attempts', type: 'int', default: 0 })
  syncAttempts!: number;

  @Column({ name: 'last_sync_error', type: 'text', nullable: true })
  lastSyncError?: string;

  @Column({ name: 'cloud_id', type: 'int', nullable: true })
  cloudId?: number; // ID dans PostgreSQL (rempli après sync)

  @Column({ name: 'is_local_creation', type: 'boolean', default: false })
  isLocalCreation!: boolean; // true si créé offline

  @Column({ name: 'last_modified_at', type: 'bigint' })
  lastModifiedAt!: number; // Timestamp pour résolution de conflits

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}


