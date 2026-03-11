// 📁 src/offline/entities/kill-switch.entity.ts
// Kill-switch serveur pour blocage d'urgence

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Raisons de blocage
 */
export enum KillSwitchReason {
  /** Abonnement non payé */
  UNPAID_SUBSCRIPTION = 'unpaid_subscription',
  
  /** Violation des conditions d'utilisation */
  TOS_VIOLATION = 'tos_violation',
  
  /** Activité suspecte détectée */
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  
  /** Demande de l'administrateur */
  ADMIN_REQUEST = 'admin_request',
  
  /** Incident de sécurité */
  SECURITY_INCIDENT = 'security_incident',
  
  /** Maintenance planifiée */
  MAINTENANCE = 'maintenance',
  
  /** Compte compromis */
  COMPROMISED_ACCOUNT = 'compromised_account',
  
  /** Autre */
  OTHER = 'other',
}

/**
 * Niveau de blocage
 */
export enum KillSwitchLevel {
  /** Avertissement seulement (log) */
  WARNING = 'warning',
  
  /** Blocage des écritures */
  WRITE_BLOCK = 'write_block',
  
  /** Blocage des écritures et modifications */
  MODIFY_BLOCK = 'modify_block',
  
  /** Blocage total (lecture seule) */
  READ_ONLY = 'read_only',
  
  /** Blocage complet (aucun accès) */
  FULL_BLOCK = 'full_block',
}

/**
 * ⛔ Kill-switch serveur
 * 
 * Permet de bloquer une structure à distance même si elle est offline.
 * Le blocage est vérifié dès la reconnexion et stocké dans le cache local.
 */
@Entity('kill_switch')
@Index('IDX_KILLSWITCH_TENANT', ['tenantId'])
@Index('IDX_KILLSWITCH_ACTIVE', ['isActive'])
@Index('IDX_KILLSWITCH_LEVEL', ['level'])
export class KillSwitch {
  @PrimaryGeneratedColumn()
  id!: number;

  /** ID de la structure (tenant) concernée */
  @Column({ name: 'tenant_id', type: 'int' })
  tenantId!: number;

  /** Kill-switch actif ? */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  /** Niveau de blocage */
  @Column({
    type: 'varchar',
    length: 20,
    enum: KillSwitchLevel,
    default: KillSwitchLevel.FULL_BLOCK,
  })
  level!: KillSwitchLevel;

  /** Raison du blocage */
  @Column({
    type: 'varchar',
    length: 30,
    enum: KillSwitchReason,
  })
  reason!: KillSwitchReason;

  /** Message à afficher à l'utilisateur */
  @Column({ type: 'text', nullable: true })
  message?: string;

  /** Message interne (pour les admins) */
  @Column({ name: 'internal_note', type: 'text', nullable: true })
  internalNote?: string;

  /** ID de l'admin qui a activé le kill-switch */
  @Column({ name: 'activated_by', type: 'int', nullable: true })
  activatedBy?: number;

  /** Date d'activation */
  @Column({ name: 'activated_at', type: 'timestamp' })
  activatedAt!: Date;

  /** Date de désactivation prévue (optionnel) */
  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt?: Date;

  /** Date de désactivation effective */
  @Column({ name: 'deactivated_at', type: 'timestamp', nullable: true })
  deactivatedAt?: Date;

  /** ID de l'admin qui a désactivé */
  @Column({ name: 'deactivated_by', type: 'int', nullable: true })
  deactivatedBy?: number;

  /** Signature HMAC pour vérification d'intégrité */
  @Column({ type: 'varchar', length: 64 })
  signature!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * Cache local du kill-switch (signé)
 */
export interface KillSwitchCache {
  tenantId: number;
  isActive: boolean;
  level: KillSwitchLevel;
  reason: KillSwitchReason;
  message?: string;
  expiresAt?: number;
  signature: string;
  cachedAt: number;
}

/**
 * DTO pour créer un kill-switch
 */
export interface CreateKillSwitchDto {
  tenantId: number;
  level: KillSwitchLevel;
  reason: KillSwitchReason;
  message?: string;
  internalNote?: string;
  activatedBy: number;
  expiresAt?: Date;
}

/**
 * DTO pour désactiver un kill-switch
 */
export interface DeactivateKillSwitchDto {
  tenantId: number;
  deactivatedBy: number;
  note?: string;
}

