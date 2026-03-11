// 📁 src/offline/services/database-routing.service.ts
// Service de routage automatique entre base locale (SQLite) et cloud (PostgreSQL)

import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { DataSource, Repository, EntityTarget, ObjectLiteral } from 'typeorm';
import { ConnectionManagerService } from './connection-manager.service';
import { 
  SqliteDataSource, 
  initializeSqliteConnection, 
  closeSqliteConnection,
  isSqliteAvailable,
} from '../config/sqlite-data-source';

/**
 * 🔀 Service de routage automatique de base de données
 * 
 * Ce service gère le basculement transparent entre :
 * - 📡 Online → PostgreSQL (Neon)
 * - 📴 Offline → SQLite (Local)
 * 
 * Fonctionnalités :
 * - Détection automatique de la connectivité
 * - Basculement transparent
 * - File d'attente pour les opérations offline
 * - Synchronisation automatique au retour online
 */
@Injectable()
export class DatabaseRoutingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseRoutingService.name);
  private sqliteInitialized = false;
  private readonly isNativeEnvironment: boolean;

  constructor(
    private readonly connectionManager: ConnectionManagerService,
    private readonly cloudDataSource: DataSource, // Injecté par TypeORM (PostgreSQL)
  ) {
    // Vérifier si on est dans un environnement natif (Electron, mobile)
    this.isNativeEnvironment = isSqliteAvailable();
  }

  async onModuleInit(): Promise<void> {
    // Initialiser SQLite seulement si disponible (environnement natif)
    if (this.isNativeEnvironment) {
      try {
        await initializeSqliteConnection();
        this.sqliteInitialized = true;
        this.logger.log('✅ SQLite local database initialized');
      } catch (error) {
        this.logger.warn('⚠️ SQLite not available, offline mode disabled');
        this.sqliteInitialized = false;
      }
    } else {
      this.logger.log('ℹ️ Web environment detected, SQLite not available');
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sqliteInitialized) {
      await closeSqliteConnection();
      this.logger.log('🔒 SQLite connection closed');
    }
  }

  /**
   * 📊 Vérifie si le mode offline est disponible
   */
  isOfflineModeAvailable(): boolean {
    return this.sqliteInitialized && this.isNativeEnvironment;
  }

  /**
   * 📡 Vérifie si on est actuellement online
   */
  isOnline(): boolean {
    return this.connectionManager.isConnected();
  }

  /**
   * 🔄 Obtient la source de données active selon la connectivité
   * 
   * @param preferLocal - Forcer l'utilisation de la base locale même si online
   */
  getActiveDataSource(preferLocal: boolean = false): DataSource {
    // Si on préfère le local et que SQLite est disponible
    if (preferLocal && this.sqliteInitialized) {
      return SqliteDataSource;
    }

    // Si online, utiliser PostgreSQL
    if (this.isOnline()) {
      return this.cloudDataSource;
    }

    // Si offline et SQLite disponible, utiliser SQLite
    if (this.sqliteInitialized) {
      return SqliteDataSource;
    }

    // Fallback : PostgreSQL (peut échouer si vraiment offline)
    this.logger.warn('⚠️ Offline but SQLite not available, attempting cloud connection');
    return this.cloudDataSource;
  }

  /**
   * 📦 Obtient un repository pour une entité donnée
   * 
   * Le repository retourné pointe vers la base active (cloud ou locale)
   * 
   * @param entity - L'entité TypeORM
   * @param forceCloud - Forcer l'utilisation du cloud
   * @param forceLocal - Forcer l'utilisation de SQLite
   */
  getRepository<T extends ObjectLiteral>(
    entity: EntityTarget<T>,
    forceCloud: boolean = false,
    forceLocal: boolean = false,
  ): Repository<T> {
    if (forceCloud) {
      return this.cloudDataSource.getRepository(entity);
    }

    if (forceLocal && this.sqliteInitialized) {
      return SqliteDataSource.getRepository(entity);
    }

    const activeDataSource = this.getActiveDataSource();
    return activeDataSource.getRepository(entity);
  }

  /**
   * 📊 Obtient le repository SQLite local (pour les entités offline uniquement)
   */
  getLocalRepository<T extends ObjectLiteral>(entity: EntityTarget<T>): Repository<T> | null {
    if (!this.sqliteInitialized) {
      return null;
    }
    return SqliteDataSource.getRepository(entity);
  }

  /**
   * ☁️ Obtient le repository cloud PostgreSQL
   */
  getCloudRepository<T extends ObjectLiteral>(entity: EntityTarget<T>): Repository<T> {
    return this.cloudDataSource.getRepository(entity);
  }

  /**
   * 🔄 Exécute une opération sur les deux bases (sync)
   * 
   * Utile pour les opérations qui doivent être persistées localement
   * ET envoyées au cloud quand disponible
   */
  async executeOnBoth<T>(
    operation: (dataSource: DataSource) => Promise<T>,
  ): Promise<{ local?: T; cloud?: T; errors: Error[] }> {
    const errors: Error[] = [];
    let localResult: T | undefined;
    let cloudResult: T | undefined;

    // Exécuter sur SQLite si disponible
    if (this.sqliteInitialized) {
      try {
        localResult = await operation(SqliteDataSource);
      } catch (error) {
        errors.push(error as Error);
        this.logger.error('❌ Local operation failed:', error);
      }
    }

    // Exécuter sur PostgreSQL si online
    if (this.isOnline()) {
      try {
        cloudResult = await operation(this.cloudDataSource);
      } catch (error) {
        errors.push(error as Error);
        this.logger.warn('⚠️ Cloud operation failed (will retry when online):', error);
      }
    }

    return { local: localResult, cloud: cloudResult, errors };
  }

  /**
   * 📈 Statistiques de routage
   */
  getRoutingStats(): {
    isOnline: boolean;
    sqliteAvailable: boolean;
    activeDatabase: 'cloud' | 'local' | 'cloud_degraded';
    offlineDuration: number;
  } {
    const isOnline = this.isOnline();
    const sqliteAvailable = this.sqliteInitialized;

    let activeDatabase: 'cloud' | 'local' | 'cloud_degraded';
    if (isOnline) {
      activeDatabase = 'cloud';
    } else if (sqliteAvailable) {
      activeDatabase = 'local';
    } else {
      activeDatabase = 'cloud_degraded';
    }

    return {
      isOnline,
      sqliteAvailable,
      activeDatabase,
      offlineDuration: this.connectionManager.getOfflineDuration(),
    };
  }
}

