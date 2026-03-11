// 📁 src/offline/entities/staff-cache.entity.ts
// Cache local du staff pour authentification offline

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffRole } from '../../staff/staff.entity';

/**
 * 👤 Cache local du staff pour mode offline
 * 
 * Stocke les informations essentielles du staff pour permettre
 * l'authentification et l'autorisation sans accès au cloud.
 */
@Entity('staff_cache')
@Index('IDX_STAFF_CACHE_USER', ['userId'])
@Index('IDX_STAFF_CACHE_EMAIL', ['email'])
export class StaffCache {
  @PrimaryColumn()
  id!: number;

  @Column({ length: 150 })
  email!: string;

  @Column({ length: 200, nullable: true })
  displayName?: string;

  @Column({
    type: 'varchar',
    length: 20,
    enum: StaffRole,
  })
  role!: StaffRole;

  /** ID de la structure (tenant) */
  @Column({ name: 'user_id' })
  userId!: number;

  /** Spécialité (pour médecins) */
  @Column({ length: 150, nullable: true })
  speciality?: string;

  /** Numéro d'ordre professionnel */
  @Column({ name: 'numero_ordre', length: 100, nullable: true })
  numeroOrdre?: string;

  /** Permissions accordées */
  @Column({ type: 'simple-json', nullable: true })
  permissions?: string[];

  /** Hash du dernier token utilisé */
  @Column({ name: 'last_token_hash', type: 'varchar', length: 64, nullable: true })
  lastTokenHash?: string;

  /** Signature HMAC pour vérification d'intégrité */
  @Column({ type: 'varchar', length: 64 })
  signature!: string;

  @CreateDateColumn({ name: 'cached_at' })
  cachedAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * Cache local de l'abonnement
 */
@Entity('subscription_cache')
@Index('IDX_SUB_CACHE_USER', ['userId'])
export class SubscriptionCache {
  @PrimaryColumn({ name: 'user_id' })
  userId!: number;

  /** Données d'abonnement sérialisées en JSON */
  @Column({ type: 'text' })
  data!: string;

  /** Signature HMAC */
  @Column({ type: 'varchar', length: 64 })
  signature!: string;

  /** Date d'expiration du cache */
  @Column({ name: 'expires_at', type: 'datetime' })
  expiresAt!: Date;

  @CreateDateColumn({ name: 'cached_at' })
  cachedAt!: Date;
}

/**
 * Blacklist locale des tokens révoqués
 */
@Entity('token_blacklist')
@Index('IDX_TOKEN_BLACKLIST_JTI', ['jti'])
@Index('IDX_TOKEN_BLACKLIST_EXPIRES', ['expiresAt'])
export class TokenBlacklist {
  @PrimaryColumn()
  jti!: string;

  /** ID du staff concerné */
  @Column({ name: 'staff_id', nullable: true })
  staffId?: number;

  /** Raison de la révocation */
  @Column({ type: 'varchar', length: 100, nullable: true })
  reason?: string;

  /** Date d'ajout à la blacklist */
  @CreateDateColumn({ name: 'revoked_at' })
  revokedAt!: Date;

  /** Date d'expiration (pour nettoyage) */
  @Column({ name: 'expires_at', type: 'datetime' })
  expiresAt!: Date;
}

/**
 * Tracking des opérations offline
 */
@Entity('offline_operations')
@Index('IDX_OFFLINE_OPS_USER', ['userId'])
@Index('IDX_OFFLINE_OPS_TYPE', ['operationType'])
@Index('IDX_OFFLINE_OPS_SYNC', ['syncStatus'])
export class OfflineOperation {
  @PrimaryColumn()
  id!: string;

  /** UUID pour sync idempotente */
  @Column({ name: 'sync_id', type: 'varchar', length: 36 })
  syncId!: string;

  /** ID de la structure */
  @Column({ name: 'user_id' })
  userId!: number;

  /** ID du staff qui a effectué l'opération */
  @Column({ name: 'staff_id' })
  staffId!: number;

  /** Type d'opération */
  @Column({ name: 'operation_type', type: 'varchar', length: 20 })
  operationType!: 'CREATE' | 'UPDATE' | 'DELETE';

  /** Type d'entité */
  @Column({ name: 'entity_type', type: 'varchar', length: 50 })
  entityType!: string;

  /** ID de l'entité */
  @Column({ name: 'entity_id', type: 'varchar', length: 100 })
  entityId!: string;

  /** Données de l'opération */
  @Column({ type: 'text' })
  data!: string;

  /** Hash de l'opération précédente (chaînage) */
  @Column({ name: 'previous_hash', type: 'varchar', length: 64 })
  previousHash!: string;

  /** Hash de cette opération */
  @Column({ type: 'varchar', length: 64 })
  hash!: string;

  /** Trust level au moment de l'opération */
  @Column({ name: 'trust_level', type: 'varchar', length: 20 })
  trustLevel!: string;

  /** Mode urgence ? */
  @Column({ name: 'is_emergency', type: 'boolean', default: false })
  isEmergency!: boolean;

  /** Statut de synchronisation */
  @Column({ name: 'sync_status', type: 'varchar', length: 20, default: 'pending' })
  syncStatus!: 'pending' | 'synced' | 'failed' | 'conflict';

  /** Nombre de tentatives */
  @Column({ name: 'sync_attempts', type: 'int', default: 0 })
  syncAttempts!: number;

  /** Dernière erreur */
  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError?: string;

  /** Index dans la chaîne */
  @Column({ name: 'chain_index', type: 'int' })
  chainIndex!: number;

  /** Timestamp de l'opération */
  @Column({ type: 'bigint' })
  timestamp!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/**
 * Tracking du temps offline
 */
@Entity('offline_session')
@Index('IDX_OFFLINE_SESSION_USER', ['userId'])
export class OfflineSession {
  @PrimaryColumn()
  id!: string;

  /** ID de la structure */
  @Column({ name: 'user_id' })
  userId!: number;

  /** Timestamp de début offline */
  @Column({ name: 'started_at', type: 'bigint' })
  startedAt!: number;

  /** Timestamp de fin offline */
  @Column({ name: 'ended_at', type: 'bigint', nullable: true })
  endedAt?: number;

  /** Durée totale en ms */
  @Column({ type: 'bigint', default: 0 })
  duration!: number;

  /** Nombre d'opérations pendant la session */
  @Column({ name: 'operations_count', type: 'int', default: 0 })
  operationsCount!: number;

  /** Trust level le plus restrictif atteint */
  @Column({ name: 'lowest_trust_level', type: 'varchar', length: 20 })
  lowestTrustLevel!: string;

  /** Session active ? */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/**
 * Tracking des syncId traités (idempotence)
 */
@Entity('processed_sync_ids')
@Index('IDX_PROCESSED_SYNC_ID', ['syncId'])
export class ProcessedSyncId {
  @PrimaryColumn({ name: 'sync_id' })
  syncId!: string;

  /** Timestamp de traitement */
  @Column({ name: 'processed_at', type: 'bigint' })
  processedAt!: number;

  /** Résultat du traitement */
  @Column({ type: 'varchar', length: 20 })
  result!: 'success' | 'failed' | 'conflict';
}

