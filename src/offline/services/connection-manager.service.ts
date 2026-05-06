// 📁 src/offline/services/connection-manager.service.ts
// Service de gestion de la connexion et détection online/offline

import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';

export interface ConnectionState {
  isOnline: boolean;
  lastOnlineAt: Date | null;
  lastOfflineAt: Date | null;
  offlineDurationMs: number;
  consecutiveFailures: number;
  lastCheckAt: Date;
}

export enum ConnectionEvent {
  ONLINE = 'connection.online',
  OFFLINE = 'connection.offline',
  DEGRADED = 'connection.degraded',
  RECOVERED = 'connection.recovered',
}

@Injectable()
export class ConnectionManagerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ConnectionManagerService.name);
  
  private state: ConnectionState = {
    isOnline: true, // Assume online au démarrage
    lastOnlineAt: new Date(),
    lastOfflineAt: null,
    offlineDurationMs: 0,
    consecutiveFailures: 0,
    lastCheckAt: new Date(),
  };

  private checkInterval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL_MS = 30000; // 30 secondes
  private readonly MAX_CONSECUTIVE_FAILURES = 3;

  constructor(
    private configService: ConfigService,
    private eventEmitter: EventEmitter2,
    @InjectDataSource('default')
    private dataSource: DataSource,
  ) {}

  async onModuleInit() {
    // ✅ Ne pas bloquer app.init() avec une vérification DB supplémentaire.
    // TypeORM a déjà validé la connexion principale ; ce service peut faire
    // son premier contrôle en arrière-plan.
    this.startPeriodicCheck();

    void this.checkConnection().catch((error) => {
      this.logger.warn(
        `Initial background connection check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    });

    this.logger.log('ConnectionManagerService initialized');
  }

  onModuleDestroy() {
    this.stopPeriodicCheck();
  }

  /**
   * Vérifie si la connexion à la base de données cloud est active
   */
  async checkConnection(): Promise<boolean> {
    const previousState = this.state.isOnline;
    
    try {
      // Tenter une requête simple vers la DB
      await this.dataSource.query('SELECT 1');
      
      // Connexion réussie
      this.state.isOnline = true;
      this.state.lastOnlineAt = new Date();
      this.state.consecutiveFailures = 0;
      this.state.offlineDurationMs = 0;
      this.state.lastCheckAt = new Date();

      // Émettre un événement si on revient online
      if (!previousState) {
        this.logger.log('🟢 Connection restored - switching to ONLINE mode');
        this.eventEmitter.emit(ConnectionEvent.RECOVERED, this.state);
        this.eventEmitter.emit(ConnectionEvent.ONLINE, this.state);
      }

      return true;
    } catch (error) {
      // Connexion échouée
      this.state.consecutiveFailures++;
      this.state.lastCheckAt = new Date();

      if (this.state.consecutiveFailures >= this.MAX_CONSECUTIVE_FAILURES) {
        // Basculer en mode offline après plusieurs échecs
        if (this.state.isOnline) {
          this.state.isOnline = false;
          this.state.lastOfflineAt = new Date();
          this.logger.warn('🔴 Connection lost - switching to OFFLINE mode');
          this.eventEmitter.emit(ConnectionEvent.OFFLINE, this.state);
        }
        
        // Calculer la durée offline
        if (this.state.lastOfflineAt) {
          this.state.offlineDurationMs = 
            Date.now() - this.state.lastOfflineAt.getTime();
        }
      } else {
        // Mode dégradé (quelques échecs mais pas encore offline)
        this.logger.warn(
          `⚠️ Connection check failed (${this.state.consecutiveFailures}/${this.MAX_CONSECUTIVE_FAILURES})`
        );
        this.eventEmitter.emit(ConnectionEvent.DEGRADED, this.state);
      }

      return false;
    }
  }

  /**
   * Retourne l'état actuel de la connexion
   */
  isConnected(): boolean {
    return this.state.isOnline;
  }

  /**
   * Retourne la durée offline en millisecondes
   */
  getOfflineDuration(): number {
    if (this.state.isOnline) {
      return 0;
    }
    
    if (this.state.lastOfflineAt) {
      return Date.now() - this.state.lastOfflineAt.getTime();
    }
    
    return 0;
  }

  /**
   * Retourne l'état complet de la connexion
   */
  getConnectionState(): ConnectionState {
    // Mettre à jour la durée offline si nécessaire
    if (!this.state.isOnline && this.state.lastOfflineAt) {
      this.state.offlineDurationMs = 
        Date.now() - this.state.lastOfflineAt.getTime();
    }
    
    return { ...this.state };
  }

  /**
   * Force une vérification de la connexion
   */
  async forceCheck(): Promise<ConnectionState> {
    await this.checkConnection();
    return this.getConnectionState();
  }

  /**
   * Démarre les vérifications périodiques
   */
  private startPeriodicCheck(): void {
    if (this.checkInterval) {
      return;
    }

    this.checkInterval = setInterval(async () => {
      await this.checkConnection();
    }, this.CHECK_INTERVAL_MS);

    this.logger.log(
      `Periodic connection check started (every ${this.CHECK_INTERVAL_MS / 1000}s)`
    );
  }

  /**
   * Arrête les vérifications périodiques
   */
  private stopPeriodicCheck(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      this.logger.log('Periodic connection check stopped');
    }
  }

  /**
   * Force le mode offline (pour tests)
   */
  forceOfflineMode(): void {
    this.state.isOnline = false;
    this.state.lastOfflineAt = new Date();
    this.state.offlineDurationMs = 0;
    this.eventEmitter.emit(ConnectionEvent.OFFLINE, this.state);
    this.logger.warn('🔴 FORCED OFFLINE MODE');
  }

  /**
   * Force le mode online (pour tests)
   */
  forceOnlineMode(): void {
    this.state.isOnline = true;
    this.state.lastOnlineAt = new Date();
    this.state.consecutiveFailures = 0;
    this.eventEmitter.emit(ConnectionEvent.ONLINE, this.state);
    this.logger.log('🟢 FORCED ONLINE MODE');
  }

  /**
   * Vérifie si le kill-switch serveur est activé
   */
  async checkKillSwitch(): Promise<boolean> {
    // Le kill-switch est un flag côté serveur qui force le blocage
    // même si la connexion est disponible
    try {
      if (!this.state.isOnline) {
        return false; // Pas de vérification possible offline
      }

      // Vérifier dans la DB si un kill-switch est activé pour cette structure
      // Ceci sera implémenté avec une table dédiée
      return false;
    } catch {
      return false;
    }
  }
}

