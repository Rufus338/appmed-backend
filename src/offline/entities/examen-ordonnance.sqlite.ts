// 📁 src/offline/entities/examen-ordonnance.sqlite.ts
// Entités SQLite pour Examen et Ordonnance (mode offline)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ExamenType, ExamenNature, ExamenStatus, ExamenPriorite } from '../../examens/examens.entity';

// ================================
// 🔬 Examen SQLite
// ================================

@Entity('examen_offline')
@Index('IDX_EXAMEN_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_EXAMEN_OFFLINE_CONSULTATION', ['consultationId'])
@Index('IDX_EXAMEN_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_EXAMEN_OFFLINE_DATE', ['createdAt'])
export class ExamenOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id', nullable: true })
  patientId?: string;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: string;

  @Column({ name: 'hospitalization_id', nullable: true })
  hospitalizationId?: string;

  @Column({ name: 'hospitalization_followup_id', nullable: true })
  hospitalizationFollowUpId?: string;

  @Column({ name: 'prescripteur_id', nullable: true })
  prescripteurId?: number;

  @Column({ type: 'varchar', length: 50 })
  type!: ExamenType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  nature?: ExamenNature;

  @Column({ type: 'text', nullable: true })
  indication?: string;

  @Column({ type: 'varchar', length: 30, default: 'DEMANDE' })
  statut!: ExamenStatus;

  @Column({ type: 'varchar', length: 20, default: 'NORMAL' })
  priorite!: ExamenPriorite;

  @Column({ type: 'text', nullable: true })
  resultat?: string;

  @Column({ type: 'text', nullable: true })
  interpretation?: string;

  @Column({ type: 'text', nullable: true })
  conclusion?: string;

  @Column({ name: 'date_realisation', type: 'datetime', nullable: true })
  dateRealisation?: Date;

  @Column({ name: 'validated_by_id', nullable: true })
  validatedById?: number;

  @Column({ name: 'validated_at', type: 'datetime', nullable: true })
  validatedAt?: Date;

  @Column({ name: 'commentaire_validation', type: 'text', nullable: true })
  commentaireValidation?: string;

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
// 💊 Ordonnance SQLite
// ================================

@Entity('ordonnance_offline')
@Index('IDX_ORDONNANCE_OFFLINE_CONSULTATION', ['consultationId'])
@Index('IDX_ORDONNANCE_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_ORDONNANCE_OFFLINE_DATE', ['createdAt'])
export class OrdonnanceOffline {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: string;

  @Column({ name: 'hospitalization_id', nullable: true })
  hospitalizationId?: string;

  @Column({ name: 'hospitalization_followup_id', nullable: true })
  hospitalizationFollowUpId?: string;

  /** Médicaments stockés en JSON */
  @Column({ type: 'text' })
  medicaments!: string; // JSON stringifié

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  @Column({ name: 'validated_by_id', nullable: true })
  validatedById?: number;

  @Column({ name: 'validated_at', type: 'datetime', nullable: true })
  validatedAt?: Date;

  @Column({ name: 'commentaire_validation', type: 'text', nullable: true })
  commentaireValidation?: string;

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

