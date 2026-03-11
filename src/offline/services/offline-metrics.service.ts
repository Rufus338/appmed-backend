// 📁 src/offline/services/offline-metrics.service.ts
// Service de métriques et observabilité pour le mode offline

import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ConnectionManagerService, ConnectionEvent } from './connection-manager.service';
import { SyncService } from './sync.service';
import { TrustLevel } from '../enums/trust-level.enum';

/**
 * Métriques collectées
 */
export interface OfflineMetrics {
  // Temps offline
  currentOfflineDuration: number;
  totalOfflineTime: number;
  averageOfflineSession: number;
  longestOfflineSession: number;
  offlineSessions: number;

  // Opérations
  totalOperationsOffline: number;
  operationsByType: Record<string, number>;
  operationsByEntity: Record<string, number>;
  operationsPerHour: number;

  // Synchronisation
  pendingOperations: number;
  syncedOperations: number;
  failedOperations: number;
  conflictsTotal: number;
  conflictsPending: number;
  conflictsResolved: number;
  lastSyncAt: Date | null;
  averageSyncDuration: number;
  syncSuccessRate: number;

  // Trust Level
  currentTrustLevel: TrustLevel;
  timeInEachTrustLevel: Record<TrustLevel, number>;

  // Performance
  averageOperationDuration: number;
  cacheHitRate: number;
  cacheMissRate: number;

  // Erreurs
  totalErrors: number;
  errorsByType: Record<string, number>;
}

/**
 * Session offline
 */
interface OfflineSession {
  startedAt: Date;
  endedAt?: Date;
  duration: number;
  operations: number;
  trustLevelReached: TrustLevel;
}

/**
 * Opération trackée
 */
interface TrackedOperation {
  timestamp: number;
  type: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: string;
  duration: number;
  trustLevel: TrustLevel;
  success: boolean;
  error?: string;
}

@Injectable()
export class OfflineMetricsService {
  private readonly logger = new Logger(OfflineMetricsService.name);

  // Historique des sessions offline
  private offlineSessions: OfflineSession[] = [];
  private currentSession: OfflineSession | null = null;

  // Opérations trackées (gardées en mémoire pour analyse)
  private trackedOperations: TrackedOperation[] = [];
  private readonly MAX_TRACKED_OPERATIONS = 10000;

  // Trust level tracking
  private trustLevelHistory: { level: TrustLevel; timestamp: number }[] = [];
  private currentTrustLevel: TrustLevel = TrustLevel.FULL;

  // Compteurs
  private counters = {
    totalOperationsOffline: 0,
    syncedOperations: 0,
    failedOperations: 0,
    conflictsTotal: 0,
    conflictsResolved: 0,
    totalErrors: 0,
    cacheHits: 0,
    cacheMisses: 0,
  };

  constructor(
    private connectionManager: ConnectionManagerService,
    private syncService: SyncService,
    private eventEmitter: EventEmitter2,
  ) {
    // Écouter les événements de connexion
    this.eventEmitter.on(ConnectionEvent.OFFLINE, () => {
      this.startOfflineSession();
    });

    this.eventEmitter.on(ConnectionEvent.ONLINE, () => {
      this.endOfflineSession();
    });
  }

  /**
   * Démarre une nouvelle session offline
   */
  private startOfflineSession(): void {
    this.currentSession = {
      startedAt: new Date(),
      duration: 0,
      operations: 0,
      trustLevelReached: TrustLevel.DEGRADED,
    };
    this.logger.log('📊 Offline session started');
  }

  /**
   * Termine la session offline courante
   */
  private endOfflineSession(): void {
    if (this.currentSession) {
      this.currentSession.endedAt = new Date();
      this.currentSession.duration =
        this.currentSession.endedAt.getTime() - this.currentSession.startedAt.getTime();

      this.offlineSessions.push(this.currentSession);

      // Garder les 100 dernières sessions
      if (this.offlineSessions.length > 100) {
        this.offlineSessions.shift();
      }

      this.logger.log(
        `📊 Offline session ended: ${this.currentSession.duration}ms, ${this.currentSession.operations} operations`
      );

      this.currentSession = null;
    }
  }

  /**
   * Enregistre une opération
   */
  trackOperation(
    type: 'CREATE' | 'UPDATE' | 'DELETE',
    entityType: string,
    duration: number,
    trustLevel: TrustLevel,
    success: boolean,
    error?: string,
  ): void {
    const operation: TrackedOperation = {
      timestamp: Date.now(),
      type,
      entityType,
      duration,
      trustLevel,
      success,
      error,
    };

    this.trackedOperations.push(operation);

    // Limiter la taille
    if (this.trackedOperations.length > this.MAX_TRACKED_OPERATIONS) {
      this.trackedOperations.shift();
    }

    // Mettre à jour les compteurs
    if (!this.connectionManager.isConnected()) {
      this.counters.totalOperationsOffline++;
      if (this.currentSession) {
        this.currentSession.operations++;
      }
    }

    if (!success) {
      this.counters.totalErrors++;
    }
  }

  /**
   * Enregistre un changement de trust level
   */
  trackTrustLevelChange(newLevel: TrustLevel): void {
    if (newLevel !== this.currentTrustLevel) {
      this.trustLevelHistory.push({
        level: this.currentTrustLevel,
        timestamp: Date.now(),
      });
      this.currentTrustLevel = newLevel;

      if (this.currentSession && this.compareTrustLevel(newLevel, this.currentSession.trustLevelReached) > 0) {
        this.currentSession.trustLevelReached = newLevel;
      }
    }
  }

  /**
   * Compare deux trust levels (retourne > 0 si a est plus restrictif que b)
   */
  private compareTrustLevel(a: TrustLevel, b: TrustLevel): number {
    const order = [TrustLevel.FULL, TrustLevel.DEGRADED, TrustLevel.LIMITED, TrustLevel.BLOCKED];
    return order.indexOf(a) - order.indexOf(b);
  }

  /**
   * Enregistre un cache hit
   */
  trackCacheHit(): void {
    this.counters.cacheHits++;
  }

  /**
   * Enregistre un cache miss
   */
  trackCacheMiss(): void {
    this.counters.cacheMisses++;
  }

  /**
   * Enregistre une sync réussie
   */
  trackSyncSuccess(): void {
    this.counters.syncedOperations++;
  }

  /**
   * Enregistre une sync échouée
   */
  trackSyncFailure(): void {
    this.counters.failedOperations++;
  }

  /**
   * Enregistre un conflit
   */
  trackConflict(resolved: boolean = false): void {
    this.counters.conflictsTotal++;
    if (resolved) {
      this.counters.conflictsResolved++;
    }
  }

  /**
   * Récupère toutes les métriques
   */
  getMetrics(): OfflineMetrics {
    const now = Date.now();
    const oneHourAgo = now - 3600000;

    // Calculer les opérations par heure
    const recentOperations = this.trackedOperations.filter(
      (op) => op.timestamp >= oneHourAgo
    );

    // Calculer le temps dans chaque trust level
    const timeInTrustLevel: Record<TrustLevel, number> = {
      [TrustLevel.FULL]: 0,
      [TrustLevel.DEGRADED]: 0,
      [TrustLevel.LIMITED]: 0,
      [TrustLevel.BLOCKED]: 0,
    };

    for (let i = 0; i < this.trustLevelHistory.length; i++) {
      const entry = this.trustLevelHistory[i];
      if (!entry) continue;
      
      const nextEntry = this.trustLevelHistory[i + 1];
      const endTime = nextEntry ? nextEntry.timestamp : now;
      timeInTrustLevel[entry.level] += endTime - entry.timestamp;
    }

    // Calculer les moyennes
    const totalOfflineTime = this.offlineSessions.reduce((sum, s) => sum + s.duration, 0);
    const averageOfflineSession =
      this.offlineSessions.length > 0
        ? totalOfflineTime / this.offlineSessions.length
        : 0;
    const longestOfflineSession =
      this.offlineSessions.length > 0
        ? Math.max(...this.offlineSessions.map((s) => s.duration))
        : 0;

    // Calculer la durée moyenne des opérations
    const successfulOps = this.trackedOperations.filter((op) => op.success);
    const averageOperationDuration =
      successfulOps.length > 0
        ? successfulOps.reduce((sum, op) => sum + op.duration, 0) / successfulOps.length
        : 0;

    // Opérations par type
    const operationsByType: Record<string, number> = {};
    const operationsByEntity: Record<string, number> = {};
    const errorsByType: Record<string, number> = {};

    for (const op of this.trackedOperations) {
      operationsByType[op.type] = (operationsByType[op.type] || 0) + 1;
      operationsByEntity[op.entityType] = (operationsByEntity[op.entityType] || 0) + 1;
      if (!op.success && op.error) {
        errorsByType[op.error] = (errorsByType[op.error] || 0) + 1;
      }
    }

    // Cache hit rate
    const totalCacheOps = this.counters.cacheHits + this.counters.cacheMisses;
    const cacheHitRate = totalCacheOps > 0 ? this.counters.cacheHits / totalCacheOps : 0;

    // Sync metrics
    const syncMetrics = this.syncService.getMetrics();

    return {
      currentOfflineDuration: this.connectionManager.getOfflineDuration(),
      totalOfflineTime,
      averageOfflineSession,
      longestOfflineSession,
      offlineSessions: this.offlineSessions.length,

      totalOperationsOffline: this.counters.totalOperationsOffline,
      operationsByType,
      operationsByEntity,
      operationsPerHour: recentOperations.length,

      pendingOperations: syncMetrics.pendingConflicts, // TODO: Récupérer des repos
      syncedOperations: this.counters.syncedOperations,
      failedOperations: this.counters.failedOperations,
      conflictsTotal: this.counters.conflictsTotal,
      conflictsPending: this.counters.conflictsTotal - this.counters.conflictsResolved,
      conflictsResolved: this.counters.conflictsResolved,
      lastSyncAt: syncMetrics.lastSyncAt,
      averageSyncDuration: syncMetrics.averageDuration,
      syncSuccessRate: syncMetrics.successRate,

      currentTrustLevel: this.currentTrustLevel,
      timeInEachTrustLevel: timeInTrustLevel,

      averageOperationDuration,
      cacheHitRate,
      cacheMissRate: 1 - cacheHitRate,

      totalErrors: this.counters.totalErrors,
      errorsByType,
    };
  }

  /**
   * Génère un rapport de métriques
   */
  generateReport(): string {
    const metrics = this.getMetrics();
    const lines: string[] = [
      '=== OFFLINE METRICS REPORT ===',
      '',
      '📡 CONNECTION STATUS',
      `  Current: ${this.connectionManager.isConnected() ? 'ONLINE' : 'OFFLINE'}`,
      `  Current offline duration: ${Math.round(metrics.currentOfflineDuration / 1000)}s`,
      `  Total offline time: ${Math.round(metrics.totalOfflineTime / 60000)}min`,
      `  Offline sessions: ${metrics.offlineSessions}`,
      `  Average session: ${Math.round(metrics.averageOfflineSession / 1000)}s`,
      `  Longest session: ${Math.round(metrics.longestOfflineSession / 1000)}s`,
      '',
      '📊 OPERATIONS',
      `  Total offline: ${metrics.totalOperationsOffline}`,
      `  Per hour: ${metrics.operationsPerHour}`,
      `  Average duration: ${Math.round(metrics.averageOperationDuration)}ms`,
      '',
      '🔄 SYNCHRONIZATION',
      `  Pending: ${metrics.pendingOperations}`,
      `  Synced: ${metrics.syncedOperations}`,
      `  Failed: ${metrics.failedOperations}`,
      `  Success rate: ${Math.round(metrics.syncSuccessRate * 100)}%`,
      `  Last sync: ${metrics.lastSyncAt?.toISOString() || 'Never'}`,
      '',
      '⚔️ CONFLICTS',
      `  Total: ${metrics.conflictsTotal}`,
      `  Resolved: ${metrics.conflictsResolved}`,
      `  Pending: ${metrics.conflictsPending}`,
      '',
      '🔐 TRUST LEVEL',
      `  Current: ${metrics.currentTrustLevel}`,
      '',
      '💾 CACHE',
      `  Hit rate: ${Math.round(metrics.cacheHitRate * 100)}%`,
      '',
      '❌ ERRORS',
      `  Total: ${metrics.totalErrors}`,
      '',
      '================================',
    ];

    return lines.join('\n');
  }

  /**
   * Export périodique des métriques (pour monitoring externe)
   */
  @Cron(CronExpression.EVERY_MINUTE)
  exportMetrics(): void {
    const metrics = this.getMetrics();

    // TODO: Envoyer vers un service de monitoring (Prometheus, DataDog, etc.)
    // Pour l'instant, on log juste les métriques clés
    this.logger.debug(
      `Metrics: offline=${!this.connectionManager.isConnected()}, ` +
      `pending=${metrics.pendingOperations}, ` +
      `trust=${metrics.currentTrustLevel}`
    );
  }

  /**
   * Réinitialise les compteurs (pour tests)
   */
  resetCounters(): void {
    this.counters = {
      totalOperationsOffline: 0,
      syncedOperations: 0,
      failedOperations: 0,
      conflictsTotal: 0,
      conflictsResolved: 0,
      totalErrors: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
    this.trackedOperations = [];
    this.trustLevelHistory = [];
    this.offlineSessions = [];
    this.currentSession = null;
  }
}

