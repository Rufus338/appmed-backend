// 📁 src/offline/entities/consultation.sqlite.ts
// Entité SQLite pour Consultation (mode offline)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ConsultationOutcome, NiveauUrgence } from '../../consultation/consultation.entity';

/**
 * 🏥 Consultation SQLite (Mode Offline)
 * 
 * Version simplifiée de l'entité Consultation pour le stockage local SQLite.
 * Contient uniquement les champs essentiels pour le fonctionnement offline.
 */
@Entity('consultation_offline')
@Index('IDX_CONSULTATION_OFFLINE_USER', ['userId'])
@Index('IDX_CONSULTATION_OFFLINE_PATIENT', ['patientId'])
@Index('IDX_CONSULTATION_OFFLINE_SYNC', ['syncStatus'])
@Index('IDX_CONSULTATION_OFFLINE_DATE', ['createdAt'])
export class ConsultationOffline {
  /** ID original de PostgreSQL (ou ID local si créé offline) */
  @PrimaryColumn()
  id!: string; // UUID ou string pour gérer les IDs temporaires

  /** ID de la structure (tenant) */
  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id', type: 'varchar', length: 100 })
  patientId!: string; // Référence à PatientOffline.id

  @Column({ name: 'medecin_id', nullable: true })
  medecinId?: number;

  @Column({ name: 'created_by_staff_id' })
  createdByStaffId!: number;

  /** Date et heure de la consultation */
  @Column({ name: 'date_consultation', type: 'datetime' })
  dateConsultation!: Date;

  /** Motif de consultation */
  @Column({ name: 'motif_consultation', type: 'text', nullable: true })
  motifConsultation?: string;

  /** Anamnèse */
  @Column({ type: 'text', nullable: true })
  anamnese?: string;

  /** Examen clinique */
  @Column({ name: 'examen_clinique', type: 'text', nullable: true })
  examenClinique?: string;

  /** Diagnostic */
  @Column({ type: 'text', nullable: true })
  diagnostic?: string;

  /** Traitement */
  @Column({ type: 'text', nullable: true })
  traitement?: string;

  /** Notes */
  @Column({ type: 'text', nullable: true })
  notes?: string;

  /** Niveau d'urgence */
  @Column({ name: 'niveau_urgence', type: 'varchar', length: 20, nullable: true })
  niveauUrgence?: NiveauUrgence;

  /** Résultat de la consultation */
  @Column({ type: 'varchar', length: 20, nullable: true })
  outcome?: ConsultationOutcome;

  /** Département */
  @Column({ name: 'department_id', nullable: true })
  departmentId?: number;

  /** Signes vitaux (JSON) */
  @Column({ name: 'signes_vitaux', type: 'text', nullable: true })
  signesVitaux?: string; // JSON stringifié

  /** Scores cliniques (JSON) */
  @Column({ name: 'scores_cliniques', type: 'text', nullable: true })
  scoresCliniques?: string; // JSON stringifié

  /** Analyse IA (JSON) */
  @Column({ name: 'analyse_ia', type: 'text', nullable: true })
  analyseIA?: string; // JSON stringifié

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


