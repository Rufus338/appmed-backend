// 📁 src/offline/entities/medical-audit-log.entity.ts
// Journal médico-légal inviolable pour audit et conformité

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { TrustLevel } from '../enums/trust-level.enum';

/**
 * Actions auditées
 */
export enum MedicalAuditAction {
  // Patients
  PATIENT_CREATE = 'patient.create',
  PATIENT_READ = 'patient.read',
  PATIENT_UPDATE = 'patient.update',
  PATIENT_DELETE = 'patient.delete',

  // Consultations
  CONSULTATION_CREATE = 'consultation.create',
  CONSULTATION_READ = 'consultation.read',
  CONSULTATION_UPDATE = 'consultation.update',
  CONSULTATION_DELETE = 'consultation.delete',
  CONSULTATION_VALIDATE = 'consultation.validate',

  // Ordonnances
  ORDONNANCE_CREATE = 'ordonnance.create',
  ORDONNANCE_READ = 'ordonnance.read',
  ORDONNANCE_UPDATE = 'ordonnance.update',
  ORDONNANCE_DELETE = 'ordonnance.delete',
  ORDONNANCE_VALIDATE = 'ordonnance.validate',

  // Examens
  EXAMEN_CREATE = 'examen.create',
  EXAMEN_READ = 'examen.read',
  EXAMEN_UPDATE = 'examen.update',
  EXAMEN_DELETE = 'examen.delete',
  EXAMEN_RESULT = 'examen.result',

  // Hospitalisation
  HOSPITALIZATION_ADMIT = 'hospitalization.admit',
  HOSPITALIZATION_UPDATE = 'hospitalization.update',
  HOSPITALIZATION_DISCHARGE = 'hospitalization.discharge',
  HOSPITALIZATION_FOLLOWUP = 'hospitalization.followup',

  // Soins infirmiers
  NURSE_OBSERVATION = 'nurse.observation',
  NURSE_ACTION = 'nurse.action',
  NURSE_MEDICATION = 'nurse.medication',

  // Chirurgie
  SURGERY_SCHEDULE = 'surgery.schedule',
  SURGERY_START = 'surgery.start',
  SURGERY_END = 'surgery.end',
  SURGERY_CANCEL = 'surgery.cancel',

  // Urgences
  EMERGENCY_OVERRIDE = 'emergency.override',
  EMERGENCY_ACCESS = 'emergency.access',

  // Authentification
  AUTH_LOGIN = 'auth.login',
  AUTH_LOGOUT = 'auth.logout',
  AUTH_REFRESH = 'auth.refresh',
  AUTH_FAILED = 'auth.failed',

  // Synchronisation
  SYNC_START = 'sync.start',
  SYNC_COMPLETE = 'sync.complete',
  SYNC_CONFLICT = 'sync.conflict',
  SYNC_FAILED = 'sync.failed',

  // Sécurité
  SECURITY_DEVICE_CHANGE = 'security.device_change',
  SECURITY_SUSPICIOUS = 'security.suspicious',
  SECURITY_BLOCKED = 'security.blocked',
}

/**
 * 📜 Journal médico-légal inviolable
 * 
 * Chaque entrée est chaînée cryptographiquement pour garantir
 * l'intégrité et la non-répudiation des actions médicales.
 */
@Entity('medical_audit_log')
@Index('IDX_AUDIT_ACTOR', ['actorId'])
@Index('IDX_AUDIT_TENANT', ['tenantId'])
@Index('IDX_AUDIT_ACTION', ['action'])
@Index('IDX_AUDIT_ENTITY', ['entityType', 'entityId'])
@Index('IDX_AUDIT_TIMESTAMP', ['timestamp'])
@Index('IDX_AUDIT_CHAIN', ['chainIndex'])
@Index('IDX_AUDIT_SYNC_STATUS', ['syncStatus'])
export class MedicalAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // === Acteur ===
  
  /** ID du staff qui a effectué l'action */
  @Column({ name: 'actor_id', type: 'int' })
  actorId!: number;

  /** Email de l'acteur (pour historique) */
  @Column({ name: 'actor_email', type: 'varchar', length: 150 })
  actorEmail!: string;

  /** Rôle de l'acteur au moment de l'action */
  @Column({ name: 'actor_role', type: 'varchar', length: 50 })
  actorRole!: string;

  /** Nom complet de l'acteur */
  @Column({ name: 'actor_name', type: 'varchar', length: 200, nullable: true })
  actorName?: string;

  // === Action ===

  /** Type d'action effectuée */
  @Column({
    type: 'varchar',
    length: 50,
    enum: MedicalAuditAction,
  })
  action!: MedicalAuditAction;

  /** Entité concernée (Patient, Consultation, etc.) */
  @Column({ name: 'entity_type', type: 'varchar', length: 50 })
  entityType!: string;

  /** ID de l'entité concernée */
  @Column({ name: 'entity_id', type: 'varchar', length: 100, nullable: true })
  entityId?: string;

  // === Contexte ===

  /** ID de la structure (tenant) */
  @Column({ name: 'tenant_id', type: 'int' })
  tenantId!: number;

  /** Niveau de confiance au moment de l'action */
  @Column({
    name: 'trust_level',
    type: 'varchar',
    length: 20,
    enum: TrustLevel,
  })
  trustLevel!: TrustLevel;

  /** Online ou Offline ? */
  @Column({ name: 'is_online', type: 'boolean' })
  isOnline!: boolean;

  /** Mode urgence activé ? */
  @Column({ name: 'is_emergency', type: 'boolean', default: false })
  isEmergency!: boolean;

  /** Durée offline en ms au moment de l'action */
  @Column({ name: 'offline_duration_ms', type: 'bigint', nullable: true })
  offlineDurationMs?: number;

  // === Détails ===

  /** Description de l'action */
  @Column({ type: 'text', nullable: true })
  description?: string;

  /** Données avant modification (pour UPDATE/DELETE) */
  @Column({ name: 'old_data', type: 'jsonb', nullable: true })
  oldData?: Record<string, any>;

  /** Données après modification (pour CREATE/UPDATE) */
  @Column({ name: 'new_data', type: 'jsonb', nullable: true })
  newData?: Record<string, any>;

  /** Métadonnées additionnelles */
  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  // === Sécurité / Device ===

  /** Hash du device ID */
  @Column({ name: 'device_id_hash', type: 'varchar', length: 64, nullable: true })
  deviceIdHash?: string;

  /** Adresse IP (hashée) */
  @Column({ name: 'ip_hash', type: 'varchar', length: 64, nullable: true })
  ipHash?: string;

  /** User Agent */
  @Column({ name: 'user_agent', type: 'varchar', length: 500, nullable: true })
  userAgent?: string;

  // === Chaînage cryptographique ===

  /** Index dans la chaîne */
  @Column({ name: 'chain_index', type: 'bigint' })
  chainIndex!: number;

  /** Hash de l'entrée précédente */
  @Column({ name: 'previous_hash', type: 'varchar', length: 64 })
  previousHash!: string;

  /** Hash de cette entrée */
  @Column({ type: 'varchar', length: 64 })
  hash!: string;

  // === Synchronisation ===

  /** UUID pour sync idempotente */
  @Column({ name: 'sync_id', type: 'uuid' })
  syncId!: string;

  /** Statut de synchronisation */
  @Column({
    name: 'sync_status',
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  syncStatus!: 'pending' | 'synced' | 'failed';

  /** Nombre de tentatives de sync */
  @Column({ name: 'sync_attempts', type: 'int', default: 0 })
  syncAttempts!: number;

  /** Dernière tentative de sync */
  @Column({ name: 'last_sync_attempt', type: 'timestamp', nullable: true })
  lastSyncAttempt?: Date;

  // === Timestamps ===

  /** Timestamp de l'action */
  @Column({ type: 'bigint' })
  timestamp!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/**
 * DTO pour créer une entrée d'audit
 */
export interface CreateMedicalAuditLogDto {
  actorId: number;
  actorEmail: string;
  actorRole: string;
  actorName?: string;
  action: MedicalAuditAction;
  entityType: string;
  entityId?: string;
  tenantId: number;
  trustLevel: TrustLevel;
  isOnline: boolean;
  isEmergency?: boolean;
  offlineDurationMs?: number;
  description?: string;
  oldData?: Record<string, any>;
  newData?: Record<string, any>;
  metadata?: Record<string, any>;
  deviceIdHash?: string;
  ipHash?: string;
  userAgent?: string;
}

