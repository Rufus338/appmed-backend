// 📁 src/offline/services/sync.service.ts
// Service de synchronisation bidirectionnelle avec gestion des conflits

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import { ConnectionManagerService, ConnectionEvent } from './connection-manager.service';
import { CryptoChainService, ChainedOperation } from './crypto-chain.service';
import { MedicalAuditService } from './medical-audit.service';
import { MedicalAuditAction } from '../entities/medical-audit-log.entity';
import { TrustLevel } from '../enums/trust-level.enum';
import { DatabaseRoutingService } from './database-routing.service';
import { PatientOffline } from '../entities/patient.sqlite';
import { ConsultationOffline } from '../entities/consultation.sqlite';
import { Patient } from '../../patient/patient.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { ProcessedSyncId } from '../entities/staff-cache.sqlite';

/**
 * Politique de résolution de conflits par entité
 */
export enum ConflictResolutionPolicy {
  /** La dernière modification gagne */
  LAST_WRITE_WINS = 'last_write_wins',
  
  /** La première modification gagne */
  FIRST_WRITE_WINS = 'first_write_wins',
  
  /** Fusion intelligente des champs */
  MERGE = 'merge',
  
  /** Versionnement obligatoire */
  VERSION = 'version',
  
  /** Résolution manuelle requise */
  MANUAL = 'manual',
}

/**
 * Configuration de résolution par entité
 */
export const CONFLICT_POLICIES: Record<string, ConflictResolutionPolicy> = {
  Patient: ConflictResolutionPolicy.MERGE,
  Consultation: ConflictResolutionPolicy.LAST_WRITE_WINS,
  Ordonnance: ConflictResolutionPolicy.VERSION,
  Examen: ConflictResolutionPolicy.LAST_WRITE_WINS,
  NurseObservation: ConflictResolutionPolicy.LAST_WRITE_WINS,
  NurseAction: ConflictResolutionPolicy.LAST_WRITE_WINS,
  Hospitalization: ConflictResolutionPolicy.MERGE,
  HospitalizationFollowUp: ConflictResolutionPolicy.LAST_WRITE_WINS,
};

/**
 * Statut d'une opération de sync
 */
export interface SyncOperationResult {
  operationId: string;
  syncId: string;
  entityType: string;
  entityId: string | number;
  status: 'success' | 'failed' | 'conflict' | 'skipped';
  error?: string;
  conflictResolution?: ConflictResolutionPolicy;
  duration: number;
}

/**
 * Résultat global d'une synchronisation
 */
export interface SyncResult {
  startedAt: Date;
  completedAt: Date;
  duration: number;
  totalOperations: number;
  success: number;
  failed: number;
  conflicts: number;
  skipped: number;
  operations: SyncOperationResult[];
}

/**
 * Conflit détecté
 */
export interface SyncConflict {
  id: string;
  entityType: string;
  entityId: string | number;
  localData: Record<string, any>;
  remoteData: Record<string, any>;
  localTimestamp: number;
  remoteTimestamp: number;
  policy: ConflictResolutionPolicy;
  resolved: boolean;
  resolution?: 'local' | 'remote' | 'merged';
  mergedData?: Record<string, any>;
}

// Stockage des conflits en attente
const pendingConflicts = new Map<string, SyncConflict>();

@Injectable()
export class SyncService implements OnModuleInit {
  private readonly logger = new Logger(SyncService.name);
  private isSyncing = false;
  private lastSyncAt: Date | null = null;
  private syncHistory: SyncResult[] = [];

  constructor(
    private connectionManager: ConnectionManagerService,
    private cryptoChain: CryptoChainService,
    private auditService: MedicalAuditService,
    private eventEmitter: EventEmitter2,
    private databaseRouting: DatabaseRoutingService,
  ) {}

  onModuleInit() {
    // Écouter les événements de reconnexion
    this.eventEmitter.on(ConnectionEvent.RECOVERED, async () => {
      this.logger.log('Connection recovered - starting sync...');
      await this.syncAll();
    });
  }

  /**
   * Synchronise toutes les opérations en attente
   */
  async syncAll(): Promise<SyncResult> {
    if (this.isSyncing) {
      this.logger.warn('Sync already in progress, skipping');
      throw new Error('Sync already in progress');
    }

    if (!this.connectionManager.isConnected()) {
      throw new Error('Cannot sync: not connected');
    }

    this.isSyncing = true;
    const startedAt = new Date();
    const operations: SyncOperationResult[] = [];

    try {
      // Log le début de la sync
      await this.logSyncEvent(MedicalAuditAction.SYNC_START, {
        startedAt: startedAt.toISOString(),
      });

      // Récupérer toutes les entités en attente de synchronisation
      const pendingOperations: ChainedOperation[] = [];

      // Récupérer les patients en attente
      const pendingPatients = await this.getPendingPatients();
      for (const patient of pendingPatients) {
        pendingOperations.push({
          id: patient.syncId,
          syncId: patient.syncId,
          entityType: 'Patient',
          entityId: patient.id,
          operationType: patient.isLocalCreation ? 'CREATE' : 'UPDATE',
          data: patient,
          timestamp: patient.lastModifiedAt,
          previousHash: '',
          hash: '',
          staffId: 0, // TODO: Récupérer depuis le contexte
          tenantId: patient.userId,
          trustLevel: 'DEGRADED',
          isEmergency: false,
          syncStatus: 'pending',
          syncAttempts: patient.syncAttempts,
          chainIndex: 0,
        });
      }

      // Récupérer les consultations en attente
      const pendingConsultations = await this.getPendingConsultations();
      for (const consultation of pendingConsultations) {
        pendingOperations.push({
          id: consultation.syncId,
          syncId: consultation.syncId,
          entityType: 'Consultation',
          entityId: consultation.id,
          operationType: consultation.isLocalCreation ? 'CREATE' : 'UPDATE',
          data: consultation,
          timestamp: consultation.lastModifiedAt,
          previousHash: '',
          hash: '',
          staffId: consultation.createdByStaffId || 0,
          tenantId: consultation.userId,
          trustLevel: 'DEGRADED',
          isEmergency: false,
          syncStatus: 'pending',
          syncAttempts: consultation.syncAttempts,
          chainIndex: 0,
        });
      }

      for (const op of pendingOperations) {
        const opStart = Date.now();
        try {
          const result = await this.syncOperation(op);
          operations.push({
            operationId: op.id,
            syncId: op.syncId,
            entityType: op.entityType,
            entityId: op.entityId,
            status: result.status,
            error: result.error,
            conflictResolution: result.conflictResolution,
            duration: Date.now() - opStart,
          });
        } catch (error: any) {
          operations.push({
            operationId: op.id,
            syncId: op.syncId,
            entityType: op.entityType,
            entityId: op.entityId,
            status: 'failed',
            error: error.message,
            duration: Date.now() - opStart,
          });
        }
      }

      const completedAt = new Date();
      const result: SyncResult = {
        startedAt,
        completedAt,
        duration: completedAt.getTime() - startedAt.getTime(),
        totalOperations: operations.length,
        success: operations.filter((o) => o.status === 'success').length,
        failed: operations.filter((o) => o.status === 'failed').length,
        conflicts: operations.filter((o) => o.status === 'conflict').length,
        skipped: operations.filter((o) => o.status === 'skipped').length,
        operations,
      };

      // Stocker dans l'historique
      this.syncHistory.push(result);
      if (this.syncHistory.length > 100) {
        this.syncHistory.shift(); // Garder les 100 derniers
      }

      this.lastSyncAt = completedAt;

      // Log la fin de la sync
      await this.logSyncEvent(MedicalAuditAction.SYNC_COMPLETE, {
        result: {
          duration: result.duration,
          success: result.success,
          failed: result.failed,
          conflicts: result.conflicts,
        },
      });

      this.logger.log(
        `Sync completed: ${result.success} success, ${result.failed} failed, ${result.conflicts} conflicts`
      );

      return result;
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Synchronise une opération individuelle
   */
  private async syncOperation(op: ChainedOperation): Promise<{
    status: 'success' | 'failed' | 'conflict' | 'skipped';
    error?: string;
    conflictResolution?: ConflictResolutionPolicy;
  }> {
    // Vérifier l'intégrité de l'opération
    if (!this.cryptoChain.verifyOperationIntegrity(op)) {
      return {
        status: 'failed',
        error: 'Operation integrity check failed',
      };
    }

    // Vérifier si c'est un doublon (idempotence)
    const isDuplicate = await this.checkDuplicateSyncId(op.syncId);
    if (isDuplicate) {
      return { status: 'skipped' };
    }

    // Vérifier les conflits
    const conflict = await this.detectConflict(op);
    if (conflict) {
      return await this.resolveConflict(op, conflict);
    }

    // Exécuter la synchronisation selon le type d'entité
    await this.syncEntity(op);

    // Marquer comme synchronisé
    await this.markSyncIdAsProcessed(op.syncId);

    return { status: 'success' };
  }

  /**
   * Détecte un conflit potentiel
   */
  private async detectConflict(
    op: ChainedOperation,
  ): Promise<SyncConflict | null> {
    try {
      const cloudRepo = this.databaseRouting.getCloudRepository<any>(this.getEntityClass(op.entityType));
      const localRepo = this.databaseRouting.getLocalRepository<any>(this.getLocalEntityClass(op.entityType));

      if (!cloudRepo || !localRepo) {
        return null;
      }

      // Récupérer l'entité locale
      const localEntity = await localRepo.findOne({ where: { id: op.entityId } });
      if (!localEntity) {
        return null;
      }

      // Si c'est une création locale, pas de conflit possible
      if ((localEntity as any).isLocalCreation && !(localEntity as any).cloudId) {
        return null;
      }

      // Récupérer l'entité cloud
      const cloudId = (localEntity as any).cloudId || op.entityId;
      const cloudEntity = await cloudRepo.findOne({ where: { id: Number(cloudId) } });

      if (!cloudEntity) {
        // L'entité n'existe pas dans le cloud, pas de conflit
        return null;
      }

      // Comparer les timestamps
      const localTimestamp = (localEntity as any).lastModifiedAt || op.timestamp;
      const cloudTimestamp = (cloudEntity as any).updatedAt 
        ? new Date((cloudEntity as any).updatedAt).getTime() 
        : Date.now();

      // Si les timestamps sont identiques ou très proches (< 1 seconde), pas de conflit
      if (Math.abs(localTimestamp - cloudTimestamp) < 1000) {
        return null;
      }

      // Conflit détecté : les deux versions ont été modifiées
      const conflict: SyncConflict = {
        id: `${op.entityType}-${op.entityId}-${Date.now()}`,
        entityType: op.entityType,
        entityId: op.entityId,
        localData: localEntity as Record<string, any>,
        remoteData: cloudEntity as Record<string, any>,
        localTimestamp,
        remoteTimestamp: cloudTimestamp,
        policy: CONFLICT_POLICIES[op.entityType] || ConflictResolutionPolicy.LAST_WRITE_WINS,
        resolved: false,
      };

      this.logger.warn(
        `Conflict detected for ${op.entityType} ${op.entityId}: local=${new Date(localTimestamp).toISOString()}, remote=${new Date(cloudTimestamp).toISOString()}`,
      );

      return conflict;
    } catch (error) {
      this.logger.error('Error detecting conflict:', error);
      return null;
    }
  }

  /**
   * Résout un conflit selon la politique
   */
  private async resolveConflict(
    op: ChainedOperation,
    conflict: SyncConflict,
  ): Promise<{
    status: 'success' | 'conflict';
    conflictResolution: ConflictResolutionPolicy;
    error?: string;
  }> {
    const policy = CONFLICT_POLICIES[op.entityType] || ConflictResolutionPolicy.LAST_WRITE_WINS;

    switch (policy) {
      case ConflictResolutionPolicy.LAST_WRITE_WINS:
        if (op.timestamp > conflict.remoteTimestamp) {
          // Local gagne - synchroniser les données locales vers le cloud
          try {
            await this.syncEntity(op);
            return { status: 'success', conflictResolution: policy };
          } catch (error: any) {
            return { status: 'conflict', conflictResolution: policy, error: error.message };
          }
        } else {
          // Remote gagne - mettre à jour les données locales avec les données du cloud
          try {
            const localRepo = this.databaseRouting.getLocalRepository<any>(this.getLocalEntityClass(op.entityType));
            if (localRepo) {
              await localRepo.update(
                { id: String(op.entityId) },
                {
                  ...conflict.remoteData,
                  syncStatus: 'synced',
                  lastModifiedAt: Date.now(),
                } as any,
              );
            }
            return { status: 'success', conflictResolution: policy };
          } catch (error: any) {
            return { status: 'conflict', conflictResolution: policy, error: error.message };
          }
        }

      case ConflictResolutionPolicy.MERGE:
        const merged = this.mergeData(conflict.localData, conflict.remoteData);
        conflict.mergedData = merged;
        conflict.resolved = true;
        conflict.resolution = 'merged';
        
        // Sauvegarder les données fusionnées
        try {
          const cloudRepo = this.databaseRouting.getCloudRepository<any>(this.getEntityClass(op.entityType));
          const localRepo = this.databaseRouting.getLocalRepository<any>(this.getLocalEntityClass(op.entityType));
          
          if (cloudRepo && localRepo) {
            // Mettre à jour dans le cloud avec les données fusionnées
            const cloudId = (conflict.localData as any).cloudId || op.entityId;
            const mappedData = this.mapToCloudEntity(op.entityType, merged);
            await cloudRepo.update(Number(cloudId), mappedData);
            
            // Mettre à jour localement avec les données fusionnées
            await localRepo.update(
              { id: String(op.entityId) },
              {
                ...merged,
                syncStatus: 'synced',
                lastModifiedAt: Date.now(),
              } as any,
            );
            
            this.logger.log(`Merged conflict for ${op.entityType} ${op.entityId}`);
          }
        } catch (error) {
          this.logger.error('Error saving merged data:', error);
          return { status: 'conflict', conflictResolution: policy, error: 'Failed to save merged data' };
        }
        
        return { status: 'success', conflictResolution: policy };

      case ConflictResolutionPolicy.VERSION:
        // Créer une nouvelle version
        // TODO: Implémenter le versionnement
        return { status: 'success', conflictResolution: policy };

      case ConflictResolutionPolicy.MANUAL:
        // Stocker le conflit pour résolution manuelle
        pendingConflicts.set(conflict.id, conflict);
        await this.logSyncEvent(MedicalAuditAction.SYNC_CONFLICT, {
          conflictId: conflict.id,
          entityType: op.entityType,
          entityId: op.entityId,
        });
        return { status: 'conflict', conflictResolution: policy };

      default:
        return { status: 'success', conflictResolution: policy };
    }
  }

  /**
   * Fusionne deux objets de données
   */
  private mergeData(
    local: Record<string, any>,
    remote: Record<string, any>,
  ): Record<string, any> {
    const merged = { ...remote };

    // Stratégie de fusion simple: prendre les champs les plus récents
    // Pour un merge plus intelligent, comparer les timestamps par champ
    for (const key of Object.keys(local)) {
      if (local[key] !== undefined && local[key] !== null) {
        if (remote[key] === undefined || remote[key] === null) {
          merged[key] = local[key];
        }
        // Si les deux ont une valeur, garder la valeur remote par défaut
      }
    }

    return merged;
  }

  /**
   * Vérifie si un syncId a déjà été traité
   */
  private async checkDuplicateSyncId(syncId: string): Promise<boolean> {
    try {
      const repo = this.databaseRouting.getLocalRepository<ProcessedSyncId>(ProcessedSyncId);
      if (!repo) return false;
      const existing = await repo.findOne({ where: { syncId } });
      return !!existing;
    } catch (error) {
      this.logger.error('Error checking duplicate sync ID:', error);
      return false;
    }
  }

  /**
   * Marque un syncId comme traité
   */
  private async markSyncIdAsProcessed(syncId: string): Promise<void> {
    try {
      const repo = this.databaseRouting.getLocalRepository<ProcessedSyncId>(ProcessedSyncId);
      if (!repo) return;
      const existing = await repo.findOne({ where: { syncId } });
      if (!existing) {
        const processed = repo.create({ syncId, processedAt: Date.now(), result: 'success' });
        await repo.save(processed);
      }
    } catch (error) {
      this.logger.error('Error marking sync ID as processed:', error);
    }
  }

  /**
   * Récupère les patients en attente de synchronisation
   */
  private async getPendingPatients(): Promise<PatientOffline[]> {
    try {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) return [];
      return await repo.find({
        where: { syncStatus: 'pending' },
        order: { lastModifiedAt: 'ASC' },
      });
    } catch (error) {
      this.logger.error('Error getting pending patients:', error);
      return [];
    }
  }

  /**
   * Récupère les consultations en attente de synchronisation
   */
  private async getPendingConsultations(): Promise<ConsultationOffline[]> {
    try {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) return [];
      return await repo.find({
        where: { syncStatus: 'pending' },
        order: { lastModifiedAt: 'ASC' },
      });
    } catch (error) {
      this.logger.error('Error getting pending consultations:', error);
      return [];
    }
  }

  /**
   * Synchronise une entité selon son type
   */
  private async syncEntity(op: ChainedOperation): Promise<void> {
    const cloudRepo = this.databaseRouting.getCloudRepository<any>(this.getEntityClass(op.entityType));
    const localRepo = this.databaseRouting.getLocalRepository<any>(this.getLocalEntityClass(op.entityType));

    if (!cloudRepo || !localRepo) {
      throw new Error(`Repositories not available for ${op.entityType}`);
    }

    if (op.operationType === 'CREATE') {
      // Créer dans le cloud
      const cloudEntity = await cloudRepo.save(this.mapToCloudEntity(op.entityType, op.data));
      
      // Mettre à jour l'entité locale avec l'ID cloud
      await localRepo.update(
        { id: op.entityId },
        {
          cloudId: (cloudEntity as any).id,
          syncStatus: 'synced',
        } as any,
      );
    } else if (op.operationType === 'UPDATE') {
      // Mettre à jour dans le cloud
      const cloudId = (op.data as any).cloudId;
      if (cloudId) {
        await cloudRepo.update(cloudId, this.mapToCloudEntity(op.entityType, op.data));
        
        // Mettre à jour le statut local
        await localRepo.update(
          { id: op.entityId },
          { syncStatus: 'synced' } as any,
        );
      }
    }
  }

  /**
   * Retourne la classe d'entité cloud selon le type
   */
  private getEntityClass(entityType: string): any {
    switch (entityType) {
      case 'Patient':
        return Patient;
      case 'Consultation':
        return Consultation;
      default:
        throw new Error(`Unknown entity type: ${entityType}`);
    }
  }

  /**
   * Retourne la classe d'entité locale selon le type
   */
  private getLocalEntityClass(entityType: string): any {
    switch (entityType) {
      case 'Patient':
        return PatientOffline;
      case 'Consultation':
        return ConsultationOffline;
      default:
        throw new Error(`Unknown entity type: ${entityType}`);
    }
  }

  /**
   * Mappe une entité locale vers une entité cloud
   */
  private mapToCloudEntity(entityType: string, localData: any): any {
    const mapped: any = { ...localData };
    
    // Supprimer les champs spécifiques à SQLite
    delete mapped.id;
    delete mapped.syncId;
    delete mapped.syncStatus;
    delete mapped.syncAttempts;
    delete mapped.lastSyncError;
    delete mapped.cloudId;
    delete mapped.isLocalCreation;
    delete mapped.lastModifiedAt;
    delete mapped.createdAt;
    delete mapped.updatedAt;

    // Mapper les IDs si nécessaire
    if (entityType === 'Patient') {
      if (mapped.userId) {
        mapped.user = { id: mapped.userId };
        delete mapped.userId;
      }
    } else if (entityType === 'Consultation') {
      if (mapped.userId) {
        mapped.user = { id: mapped.userId };
        delete mapped.userId;
      }
      if (mapped.patientId && typeof mapped.patientId === 'string') {
        // Si c'est un ID local, on doit le résoudre
        // Pour l'instant, on garde le patientId tel quel
        mapped.patient = { id: Number(mapped.patientId) };
        delete mapped.patientId;
      }
    }

    return mapped;
  }

  /**
   * Log un événement de synchronisation
   */
  private async logSyncEvent(
    action: MedicalAuditAction,
    metadata: Record<string, any>,
  ): Promise<void> {
    try {
      await this.auditService.log({
        actorId: 0, // Système
        actorEmail: 'system@appmed.local',
        actorRole: 'SYSTEM',
        action,
        entityType: 'Sync',
        tenantId: 0, // TODO: Multi-tenant
        trustLevel: TrustLevel.FULL,
        isOnline: true,
        metadata,
      });
    } catch (error) {
      this.logger.error('Failed to log sync event:', error);
    }
  }

  /**
   * Synchronisation automatique périodique
   * ⚠️ DÉSACTIVÉE TEMPORAIREMENT pour améliorer les performances
   * TODO: Réactiver après optimisation du système d'audit
   */
  // @Cron(CronExpression.EVERY_5_MINUTES)
  async periodicSync(): Promise<void> {
    if (!this.connectionManager.isConnected()) {
      return;
    }

    try {
      await this.syncAll();
    } catch (error) {
      this.logger.error('Periodic sync failed:', error);
    }
  }

  /**
   * Récupère les conflits en attente de résolution manuelle
   */
  getPendingConflicts(): SyncConflict[] {
    return Array.from(pendingConflicts.values()).filter((c) => !c.resolved);
  }

  /**
   * Résout manuellement un conflit
   */
  async resolveConflictManually(
    conflictId: string,
    resolution: 'local' | 'remote' | 'merged',
    mergedData?: Record<string, any>,
  ): Promise<void> {
    const conflict = pendingConflicts.get(conflictId);
    if (!conflict) {
      throw new Error('Conflict not found');
    }

    conflict.resolved = true;
    conflict.resolution = resolution;
    conflict.mergedData = mergedData;

    // Appliquer la résolution au repository
    try {
      const cloudRepo = this.databaseRouting.getCloudRepository<any>(this.getEntityClass(conflict.entityType));
      const localRepo = this.databaseRouting.getLocalRepository<any>(this.getLocalEntityClass(conflict.entityType));

      if (!cloudRepo || !localRepo) {
        throw new Error('Repositories not available');
      }

      const cloudId = (conflict.localData as any).cloudId || conflict.entityId;

      if (resolution === 'local') {
        // Appliquer les données locales au cloud
        const mappedData = this.mapToCloudEntity(conflict.entityType, conflict.localData);
        await cloudRepo.update(Number(cloudId), mappedData);
        
        // Mettre à jour le statut local
        await localRepo.update(
          { id: String(conflict.entityId) },
          { syncStatus: 'synced', lastModifiedAt: Date.now() } as any,
        );
      } else if (resolution === 'remote') {
        // Appliquer les données cloud au local
        await localRepo.update(
          { id: String(conflict.entityId) },
          {
            ...conflict.remoteData,
            syncStatus: 'synced',
            lastModifiedAt: Date.now(),
          } as any,
        );
      } else if (resolution === 'merged' && mergedData) {
        // Appliquer les données fusionnées
        const mappedData = this.mapToCloudEntity(conflict.entityType, mergedData);
        await cloudRepo.update(Number(cloudId), mappedData);
        
        await localRepo.update(
          { id: String(conflict.entityId) },
          {
            ...mergedData,
            syncStatus: 'synced',
            lastModifiedAt: Date.now(),
          } as any,
        );
      }

      // Retirer du cache des conflits en attente
      pendingConflicts.delete(conflictId);

      this.logger.log(`Conflict ${conflictId} resolved: ${resolution}`);
    } catch (error: any) {
      this.logger.error(`Error applying conflict resolution for ${conflictId}:`, error);
      throw error;
    }
  }

  /**
   * Récupère l'historique de synchronisation
   */
  getSyncHistory(): SyncResult[] {
    return this.syncHistory;
  }

  /**
   * Récupère les métriques de synchronisation
   */
  getMetrics(): {
    lastSyncAt: Date | null;
    isSyncing: boolean;
    pendingConflicts: number;
    totalSyncs: number;
    averageDuration: number;
    successRate: number;
  } {
    const totalSyncs = this.syncHistory.length;
    const averageDuration =
      totalSyncs > 0
        ? this.syncHistory.reduce((sum, s) => sum + s.duration, 0) / totalSyncs
        : 0;
    const totalOps = this.syncHistory.reduce((sum, s) => sum + s.totalOperations, 0);
    const successOps = this.syncHistory.reduce((sum, s) => sum + s.success, 0);
    const successRate = totalOps > 0 ? successOps / totalOps : 1;

    return {
      lastSyncAt: this.lastSyncAt,
      isSyncing: this.isSyncing,
      pendingConflicts: this.getPendingConflicts().length,
      totalSyncs,
      averageDuration,
      successRate,
    };
  }
}

