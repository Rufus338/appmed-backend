// 📁 src/offline/repositories/base.repository.interface.ts
// Interface de base pour le Repository Pattern DDD

import { FindOptionsWhere, DeepPartial } from 'typeorm';

/**
 * 🧱 Interface de Repository générique (DDD)
 * 
 * Toutes les entités doivent passer par ce repository.
 * Aucun accès direct aux repositories TypeORM !
 * 
 * Implémentations:
 * - PatientRepositoryOnline (PostgreSQL/Neon)
 * - PatientRepositoryOffline (SQLite)
 * - PatientRepositoryRouter (routage automatique)
 */
export interface IBaseRepository<T, ID = number> {
  /**
   * Sauvegarde une entité (création ou mise à jour)
   */
  save(entity: DeepPartial<T>): Promise<T>;

  /**
   * Sauvegarde plusieurs entités
   */
  saveMany(entities: DeepPartial<T>[]): Promise<T[]>;

  /**
   * Trouve une entité par son ID
   */
  findById(id: ID): Promise<T | null>;

  /**
   * Trouve une entité par critères
   */
  findOne(where: FindOptionsWhere<T>): Promise<T | null>;

  /**
   * Trouve toutes les entités correspondant aux critères
   */
  findMany(where?: FindOptionsWhere<T>): Promise<T[]>;

  /**
   * Trouve avec pagination
   */
  findPaginated(
    where: FindOptionsWhere<T>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<T>>;

  /**
   * Met à jour une entité par ID
   */
  update(id: ID, data: DeepPartial<T>): Promise<T | null>;

  /**
   * Supprime une entité par ID (soft delete recommandé)
   */
  delete(id: ID): Promise<boolean>;

  /**
   * Supprime plusieurs entités
   */
  deleteMany(where: FindOptionsWhere<T>): Promise<number>;

  /**
   * Compte les entités
   */
  count(where?: FindOptionsWhere<T>): Promise<number>;

  /**
   * Vérifie si une entité existe
   */
  exists(where: FindOptionsWhere<T>): Promise<boolean>;
}

/**
 * Options de pagination
 */
export interface PaginationOptions {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

/**
 * Résultat paginé
 */
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

/**
 * 🔄 Interface pour le Repository Routé (Online/Offline)
 */
export interface IRoutedRepository<T, ID = number> extends IBaseRepository<T, ID> {
  /**
   * Retourne si on est actuellement en mode online ou offline
   */
  isOnline(): boolean;

  /**
   * Force le mode online (pour tests)
   */
  forceOnline(): void;

  /**
   * Force le mode offline (pour tests)
   */
  forceOffline(): void;

  /**
   * Réinitialise le mode automatique
   */
  resetMode(): void;

  /**
   * Récupère les opérations en attente de synchronisation
   */
  getPendingOperations(): Promise<PendingOperation<T>[]>;

  /**
   * Marque une opération comme synchronisée
   */
  markAsSynced(operationId: string): Promise<void>;
}

/**
 * Opération en attente de synchronisation
 */
export interface PendingOperation<T> {
  id: string;
  syncId: string;
  type: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: string;
  entityId: string | number;
  data: DeepPartial<T>;
  timestamp: number;
  attempts: number;
  lastAttempt?: number;
  error?: string;
}

/**
 * 📊 Interface pour les métriques de synchronisation
 */
export interface SyncMetrics {
  pendingOperations: number;
  syncedOperations: number;
  failedOperations: number;
  lastSyncAt: Date | null;
  lastSyncDuration: number;
  averageSyncDuration: number;
  conflictsResolved: number;
  conflictsPending: number;
}

