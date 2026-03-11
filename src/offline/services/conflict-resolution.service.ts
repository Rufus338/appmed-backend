// 📁 src/offline/services/conflict-resolution.service.ts
// Service de résolution de conflits avancée (Phase 4.2)

import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

/**
 * 📊 Stratégie de résolution par champ
 */
export interface FieldResolutionStrategy {
  fieldName: string;
  strategy: 'local_wins' | 'remote_wins' | 'latest' | 'merge' | 'manual';
  mergeFunction?: (local: any, remote: any) => any;
}

/**
 * 📋 Configuration de résolution par entité
 */
export interface EntityConflictConfig {
  entityType: string;
  defaultStrategy: 'local_wins' | 'remote_wins' | 'latest' | 'merge' | 'manual';
  fieldStrategies: FieldResolutionStrategy[];
  requireManualReview: boolean;
  createVersion: boolean;
}

/**
 * 🔄 Version d'une entité
 */
export interface EntityVersion {
  id: string;
  entityType: string;
  entityId: string;
  version: number;
  data: Record<string, any>;
  timestamp: number;
  source: 'local' | 'remote' | 'merged';
  hash: string;
}

/**
 * 📝 Conflit détaillé
 */
export interface DetailedConflict {
  id: string;
  entityType: string;
  entityId: string | number;
  localData: Record<string, any>;
  remoteData: Record<string, any>;
  localTimestamp: number;
  remoteTimestamp: number;
  fieldConflicts: FieldConflict[];
  suggestedResolution: Record<string, any>;
  status: 'pending' | 'resolved' | 'escalated';
  createdAt: Date;
  resolvedAt?: Date;
  resolvedBy?: number;
  resolutionNotes?: string;
}

/**
 * 🔍 Conflit de champ
 */
export interface FieldConflict {
  fieldName: string;
  localValue: any;
  remoteValue: any;
  suggestedValue: any;
  strategy: string;
  requiresManual: boolean;
}

// Configurations par défaut par entité
const DEFAULT_ENTITY_CONFIGS: EntityConflictConfig[] = [
  {
    entityType: 'Patient',
    defaultStrategy: 'merge',
    requireManualReview: false,
    createVersion: true,
    fieldStrategies: [
      { fieldName: 'firstName', strategy: 'latest' },
      { fieldName: 'lastName', strategy: 'latest' },
      { fieldName: 'phone', strategy: 'latest' },
      { fieldName: 'email', strategy: 'latest' },
      { fieldName: 'address', strategy: 'latest' },
      { fieldName: 'antecedentsMedicaux', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
      { fieldName: 'allergies', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
      { fieldName: 'notes', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n---\n${r || ''}`.trim() },
    ],
  },
  {
    entityType: 'Consultation',
    defaultStrategy: 'latest',
    requireManualReview: true,
    createVersion: true,
    fieldStrategies: [
      { fieldName: 'diagnostic', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
      { fieldName: 'traitement', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
      { fieldName: 'notes', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n---\n${r || ''}`.trim() },
      { fieldName: 'signesVitaux', strategy: 'latest' },
      { fieldName: 'analyseIA', strategy: 'remote_wins' },
    ],
  },
  {
    entityType: 'NurseObservation',
    defaultStrategy: 'latest',
    requireManualReview: false,
    createVersion: false,
    fieldStrategies: [
      { fieldName: 'valeur', strategy: 'latest' },
      { fieldName: 'notes', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
    ],
  },
  {
    entityType: 'Ordonnance',
    defaultStrategy: 'manual',
    requireManualReview: true,
    createVersion: true,
    fieldStrategies: [
      { fieldName: 'medicaments', strategy: 'manual' },
      { fieldName: 'remarques', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
    ],
  },
  {
    entityType: 'Hospitalization',
    defaultStrategy: 'merge',
    requireManualReview: true,
    createVersion: true,
    fieldStrategies: [
      { fieldName: 'status', strategy: 'latest' },
      { fieldName: 'notes', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
      { fieldName: 'treatmentPlan', strategy: 'merge', mergeFunction: (l, r) => `${l || ''}\n${r || ''}`.trim() },
    ],
  },
];

// Stockage en mémoire
const pendingConflicts = new Map<string, DetailedConflict>();
const entityVersions = new Map<string, EntityVersion[]>();
const entityConfigs = new Map<string, EntityConflictConfig>();

@Injectable()
export class ConflictResolutionService {
  private readonly logger = new Logger(ConflictResolutionService.name);

  constructor(private eventEmitter: EventEmitter2) {
    // Charger les configurations par défaut
    for (const config of DEFAULT_ENTITY_CONFIGS) {
      entityConfigs.set(config.entityType, config);
    }
  }

  // ================================
  // 🔍 Analyse des conflits
  // ================================

  /**
   * Analyse un conflit et génère les détails
   */
  analyzeConflict(
    entityType: string,
    entityId: string | number,
    localData: Record<string, any>,
    remoteData: Record<string, any>,
    localTimestamp: number,
    remoteTimestamp: number,
  ): DetailedConflict {
    const config = entityConfigs.get(entityType) || this.getDefaultConfig(entityType);
    const fieldConflicts: FieldConflict[] = [];
    const suggestedResolution: Record<string, any> = {};

    // Analyser chaque champ
    const allFields = new Set([...Object.keys(localData), ...Object.keys(remoteData)]);

    for (const fieldName of allFields) {
      const localValue = localData[fieldName];
      const remoteValue = remoteData[fieldName];

      // Ignorer les champs de métadonnées
      if (['syncId', 'syncStatus', 'syncAttempts', 'cloudId', 'isLocalCreation', 'lastModifiedAt'].includes(fieldName)) {
        continue;
      }

      // Comparer les valeurs
      if (JSON.stringify(localValue) !== JSON.stringify(remoteValue)) {
        const fieldStrategy = config.fieldStrategies.find((f) => f.fieldName === fieldName);
        const strategy = fieldStrategy?.strategy || config.defaultStrategy;

        let suggestedValue: any;

        switch (strategy) {
          case 'local_wins':
            suggestedValue = localValue;
            break;
          case 'remote_wins':
            suggestedValue = remoteValue;
            break;
          case 'latest':
            suggestedValue = localTimestamp > remoteTimestamp ? localValue : remoteValue;
            break;
          case 'merge':
            if (fieldStrategy?.mergeFunction) {
              suggestedValue = fieldStrategy.mergeFunction(localValue, remoteValue);
            } else {
              suggestedValue = localTimestamp > remoteTimestamp ? localValue : remoteValue;
            }
            break;
          case 'manual':
            suggestedValue = null;
            break;
        }

        fieldConflicts.push({
          fieldName,
          localValue,
          remoteValue,
          suggestedValue,
          strategy,
          requiresManual: strategy === 'manual',
        });

        if (suggestedValue !== null) {
          suggestedResolution[fieldName] = suggestedValue;
        }
      } else {
        suggestedResolution[fieldName] = localValue;
      }
    }

    const conflict: DetailedConflict = {
      id: `${entityType}-${entityId}-${Date.now()}`,
      entityType,
      entityId,
      localData,
      remoteData,
      localTimestamp,
      remoteTimestamp,
      fieldConflicts,
      suggestedResolution,
      status: fieldConflicts.some((f) => f.requiresManual) || config.requireManualReview ? 'pending' : 'resolved',
      createdAt: new Date(),
    };

    // Stocker si en attente
    if (conflict.status === 'pending') {
      pendingConflicts.set(conflict.id, conflict);
      this.eventEmitter.emit('conflict.created', conflict);
    }

    return conflict;
  }

  /**
   * Résout automatiquement un conflit
   */
  autoResolve(conflict: DetailedConflict): Record<string, any> {
    if (conflict.fieldConflicts.some((f) => f.requiresManual)) {
      throw new Error('Ce conflit nécessite une résolution manuelle');
    }

    const resolved = { ...conflict.suggestedResolution };
    
    conflict.status = 'resolved';
    conflict.resolvedAt = new Date();
    
    pendingConflicts.delete(conflict.id);
    this.eventEmitter.emit('conflict.resolved', { conflict, data: resolved });

    this.logger.log(`✅ Conflict ${conflict.id} auto-resolved`);
    return resolved;
  }

  /**
   * Résout manuellement un conflit
   */
  manualResolve(
    conflictId: string,
    resolvedData: Record<string, any>,
    resolvedBy: number,
    notes?: string,
  ): DetailedConflict {
    const conflict = pendingConflicts.get(conflictId);
    if (!conflict) {
      throw new Error('Conflit non trouvé');
    }

    conflict.status = 'resolved';
    conflict.resolvedAt = new Date();
    conflict.resolvedBy = resolvedBy;
    conflict.resolutionNotes = notes;
    conflict.suggestedResolution = resolvedData;

    pendingConflicts.delete(conflictId);
    this.eventEmitter.emit('conflict.resolved', { conflict, data: resolvedData });

    this.logger.log(`✅ Conflict ${conflictId} manually resolved by staff ${resolvedBy}`);
    return conflict;
  }

  // ================================
  // 📚 Versionnement
  // ================================

  /**
   * Crée une nouvelle version d'une entité
   */
  createVersion(
    entityType: string,
    entityId: string,
    data: Record<string, any>,
    source: 'local' | 'remote' | 'merged',
  ): EntityVersion {
    const key = `${entityType}-${entityId}`;
    const existing = entityVersions.get(key) || [];
    const version = existing.length + 1;

    const entityVersion: EntityVersion = {
      id: crypto.randomUUID(),
      entityType,
      entityId,
      version,
      data,
      timestamp: Date.now(),
      source,
      hash: this.hashData(data),
    };

    existing.push(entityVersion);
    entityVersions.set(key, existing);

    // Garder les 10 dernières versions maximum
    if (existing.length > 10) {
      existing.shift();
    }

    this.logger.debug(`📚 Created version ${version} for ${entityType} ${entityId}`);
    return entityVersion;
  }

  /**
   * Récupère l'historique des versions
   */
  getVersionHistory(entityType: string, entityId: string): EntityVersion[] {
    const key = `${entityType}-${entityId}`;
    return entityVersions.get(key) || [];
  }

  /**
   * Restaure une version précédente
   */
  restoreVersion(entityType: string, entityId: string, version: number): EntityVersion | null {
    const history = this.getVersionHistory(entityType, entityId);
    const targetVersion = history.find((v) => v.version === version);
    
    if (targetVersion) {
      // Créer une nouvelle version avec les données restaurées
      this.createVersion(entityType, entityId, targetVersion.data, 'local');
      this.logger.log(`🔄 Restored version ${version} for ${entityType} ${entityId}`);
    }

    return targetVersion || null;
  }

  // ================================
  // 📊 API
  // ================================

  /**
   * Récupère les conflits en attente
   */
  getPendingConflicts(entityType?: string): DetailedConflict[] {
    const conflicts = Array.from(pendingConflicts.values());
    if (entityType) {
      return conflicts.filter((c) => c.entityType === entityType);
    }
    return conflicts;
  }

  /**
   * Récupère un conflit par ID
   */
  getConflict(conflictId: string): DetailedConflict | undefined {
    return pendingConflicts.get(conflictId);
  }

  /**
   * Configure la résolution pour une entité
   */
  configureEntity(config: EntityConflictConfig): void {
    entityConfigs.set(config.entityType, config);
    this.logger.log(`⚙️ Configured conflict resolution for ${config.entityType}`);
  }

  /**
   * Configuration par défaut pour une entité non configurée
   */
  private getDefaultConfig(entityType: string): EntityConflictConfig {
    return {
      entityType,
      defaultStrategy: 'latest',
      requireManualReview: false,
      createVersion: false,
      fieldStrategies: [],
    };
  }

  /**
   * Hash des données pour le versionnement
   */
  private hashData(data: Record<string, any>): string {
    const json = JSON.stringify(data, Object.keys(data).sort());
    return crypto.createHash('sha256').update(json).digest('hex').substring(0, 16);
  }
}

