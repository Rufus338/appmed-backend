// 📁 src/offline/repositories/abstract-routed.repository.ts
// Repository abstrait avec routage automatique Online/Offline

import { Logger } from '@nestjs/common';
import { DeepPartial, FindOptionsWhere } from 'typeorm';
import * as crypto from 'crypto';

import {
  IRoutedRepository,
  IBaseRepository,
  PaginationOptions,
  PaginatedResult,
  PendingOperation,
} from './base.repository.interface';
import { ConnectionManagerService } from '../services/connection-manager.service';
import { CryptoChainService, ChainedOperation } from '../services/crypto-chain.service';
import { TrustLevel, isActionAllowed } from '../enums/trust-level.enum';

/**
 * 🔄 Repository abstrait avec routage automatique
 * 
 * Cette classe doit être étendue pour chaque entité.
 * Elle gère automatiquement le routage entre online et offline.
 */
export abstract class AbstractRoutedRepository<T, ID = number>
  implements IRoutedRepository<T, ID>
{
  protected readonly logger: Logger;
  protected forceMode: 'online' | 'offline' | null = null;

  // Stockage des opérations en attente (en mémoire pour l'instant)
  protected pendingOperations: Map<string, PendingOperation<T>> = new Map();

  constructor(
    protected readonly entityName: string,
    protected readonly connectionManager: ConnectionManagerService,
    protected readonly cryptoChain: CryptoChainService,
    protected readonly onlineRepository: IBaseRepository<T, ID>,
    protected readonly offlineRepository: IBaseRepository<T, ID>,
  ) {
    this.logger = new Logger(`${entityName}RoutedRepository`);
  }

  /**
   * Retourne le repository actif selon le mode
   */
  protected getActiveRepository(): IBaseRepository<T, ID> {
    if (this.isOnline()) {
      return this.onlineRepository;
    }
    return this.offlineRepository;
  }

  /**
   * Vérifie si on est en mode online
   */
  isOnline(): boolean {
    if (this.forceMode) {
      return this.forceMode === 'online';
    }
    return this.connectionManager.isConnected();
  }

  forceOnline(): void {
    this.forceMode = 'online';
    this.logger.warn('FORCED ONLINE MODE');
  }

  forceOffline(): void {
    this.forceMode = 'offline';
    this.logger.warn('FORCED OFFLINE MODE');
  }

  resetMode(): void {
    this.forceMode = null;
    this.logger.log('Mode reset to automatic');
  }

  /**
   * Sauvegarde une entité
   */
  async save(entity: DeepPartial<T>): Promise<T> {
    const isOnline = this.isOnline();

    if (isOnline) {
      // Mode online: sauvegarder directement + sync vers offline
      const saved = await this.onlineRepository.save(entity);
      await this.syncToOffline(saved);
      return saved;
    } else {
      // Mode offline: sauvegarder localement + créer opération de sync
      const saved = await this.offlineRepository.save(entity);
      await this.createPendingOperation('CREATE', saved);
      return saved;
    }
  }

  async saveMany(entities: DeepPartial<T>[]): Promise<T[]> {
    const results: T[] = [];
    for (const entity of entities) {
      results.push(await this.save(entity));
    }
    return results;
  }

  async findById(id: ID): Promise<T | null> {
    const repo = this.getActiveRepository();
    return repo.findById(id);
  }

  async findOne(where: FindOptionsWhere<T>): Promise<T | null> {
    const repo = this.getActiveRepository();
    return repo.findOne(where);
  }

  async findMany(where?: FindOptionsWhere<T>): Promise<T[]> {
    const repo = this.getActiveRepository();
    return repo.findMany(where);
  }

  async findPaginated(
    where: FindOptionsWhere<T>,
    options: PaginationOptions,
  ): Promise<PaginatedResult<T>> {
    const repo = this.getActiveRepository();
    return repo.findPaginated(where, options);
  }

  async update(id: ID, data: DeepPartial<T>): Promise<T | null> {
    const isOnline = this.isOnline();

    if (isOnline) {
      const updated = await this.onlineRepository.update(id, data);
      if (updated) {
        await this.syncToOffline(updated);
      }
      return updated;
    } else {
      const updated = await this.offlineRepository.update(id, data);
      if (updated) {
        await this.createPendingOperation('UPDATE', updated);
      }
      return updated;
    }
  }

  async delete(id: ID): Promise<boolean> {
    const isOnline = this.isOnline();

    if (isOnline) {
      const result = await this.onlineRepository.delete(id);
      if (result) {
        await this.offlineRepository.delete(id);
      }
      return result;
    } else {
      const result = await this.offlineRepository.delete(id);
      if (result) {
        await this.createPendingOperation('DELETE', { id } as any);
      }
      return result;
    }
  }

  async deleteMany(where: FindOptionsWhere<T>): Promise<number> {
    const repo = this.getActiveRepository();
    return repo.deleteMany(where);
  }

  async count(where?: FindOptionsWhere<T>): Promise<number> {
    const repo = this.getActiveRepository();
    return repo.count(where);
  }

  async exists(where: FindOptionsWhere<T>): Promise<boolean> {
    const repo = this.getActiveRepository();
    return repo.exists(where);
  }

  /**
   * Récupère les opérations en attente
   */
  async getPendingOperations(): Promise<PendingOperation<T>[]> {
    return Array.from(this.pendingOperations.values());
  }

  /**
   * Marque une opération comme synchronisée
   */
  async markAsSynced(operationId: string): Promise<void> {
    this.pendingOperations.delete(operationId);
    this.logger.debug(`Operation ${operationId} marked as synced`);
  }

  /**
   * Crée une opération en attente de synchronisation
   */
  protected async createPendingOperation(
    type: 'CREATE' | 'UPDATE' | 'DELETE',
    entity: T,
  ): Promise<void> {
    const entityId = this.getEntityId(entity);
    const syncId = crypto.randomUUID();

    const operation: PendingOperation<T> = {
      id: crypto.randomUUID(),
      syncId,
      type,
      entityType: this.entityName,
      entityId,
      data: entity as DeepPartial<T>,
      timestamp: Date.now(),
      attempts: 0,
    };

    this.pendingOperations.set(operation.id, operation);

    this.logger.debug(
      `Created pending operation: ${type} ${this.entityName}:${entityId}`
    );
  }

  /**
   * Synchronise une entité vers le cache offline
   */
  protected async syncToOffline(entity: T): Promise<void> {
    try {
      await this.offlineRepository.save(entity as DeepPartial<T>);
    } catch (error) {
      this.logger.warn(`Failed to sync ${this.entityName} to offline cache:`, error);
    }
  }

  /**
   * Synchronise toutes les opérations en attente vers le cloud
   */
  async syncPendingToCloud(): Promise<{
    success: number;
    failed: number;
    conflicts: number;
  }> {
    if (!this.isOnline()) {
      throw new Error('Cannot sync: not connected');
    }

    let success = 0;
    let failed = 0;
    let conflicts = 0;

    const operations = await this.getPendingOperations();

    for (const op of operations) {
      try {
        // Vérifier si l'opération est un doublon (idempotence via syncId)
        const isDuplicate = await this.checkDuplicate(op.syncId);
        if (isDuplicate) {
          this.logger.debug(`Skipping duplicate operation: ${op.syncId}`);
          await this.markAsSynced(op.id);
          success++;
          continue;
        }

        // Exécuter l'opération
        switch (op.type) {
          case 'CREATE':
            await this.onlineRepository.save(op.data);
            break;
          case 'UPDATE':
            await this.onlineRepository.update(op.entityId as ID, op.data);
            break;
          case 'DELETE':
            await this.onlineRepository.delete(op.entityId as ID);
            break;
        }

        await this.markAsSynced(op.id);
        success++;
      } catch (error: any) {
        op.attempts++;
        op.lastAttempt = Date.now();
        op.error = error.message;

        if (this.isConflictError(error)) {
          conflicts++;
          // Gérer le conflit selon la politique métier
          await this.handleConflict(op, error);
        } else {
          failed++;
        }
      }
    }

    return { success, failed, conflicts };
  }

  /**
   * Vérifie si une opération est un doublon
   */
  protected async checkDuplicate(_syncId: string): Promise<boolean> {
    // TODO: Implémenter avec une table de tracking des syncId
    return false;
  }

  /**
   * Vérifie si une erreur est un conflit
   */
  protected isConflictError(error: any): boolean {
    return (
      error.code === '23505' || // PostgreSQL unique violation
      error.message?.includes('conflict') ||
      error.message?.includes('duplicate')
    );
  }

  /**
   * Gère un conflit de synchronisation
   * À surcharger dans les implémentations spécifiques
   */
  protected async handleConflict(
    _operation: PendingOperation<T>,
    _error: any,
  ): Promise<void> {
    // Par défaut: last write wins
    this.logger.warn(
      `Conflict detected for ${_operation.entityType}:${_operation.entityId}, using last write wins`
    );
  }

  /**
   * Récupère l'ID d'une entité (à surcharger si nécessaire)
   */
  protected getEntityId(entity: T): string | number {
    return (entity as any).id;
  }

  /**
   * Vérifie si une action est autorisée selon le trust level
   */
  protected checkTrustLevel(
    trustLevel: TrustLevel,
    action: 'canCreate' | 'canUpdate' | 'canDelete',
  ): boolean {
    return isActionAllowed(trustLevel, action);
  }
}

