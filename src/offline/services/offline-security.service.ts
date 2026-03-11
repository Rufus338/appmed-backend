// 📁 src/offline/services/offline-security.service.ts
// Service de sécurité avancée pour le mode offline (Phase 4.1)

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import { ConnectionManagerService } from './connection-manager.service';
import { AuthOfflineService } from './auth-offline.service';
import { TrustLevel, TRUST_LEVEL_THRESHOLDS } from '../enums/trust-level.enum';

/**
 * 🔐 Configuration de sécurité offline
 */
export interface OfflineSecurityConfig {
  /** Nombre maximum d'opérations offline par heure */
  maxOperationsPerHour: number;
  
  /** Nombre maximum de patients créés offline par jour */
  maxPatientsPerDay: number;
  
  /** Nombre maximum de consultations offline par jour */
  maxConsultationsPerDay: number;
  
  /** Durée maximale offline (ms) avant blocage */
  maxOfflineDuration: number;
  
  /** Activer la vérification périodique d'abonnement */
  enablePeriodicSubscriptionCheck: boolean;
  
  /** Intervalle de vérification d'abonnement (ms) */
  subscriptionCheckInterval: number;
  
  /** Activer la détection d'anomalies */
  enableAnomalyDetection: boolean;
}

/**
 * 📊 Statistiques d'utilisation offline
 */
export interface OfflineUsageStats {
  operationsThisHour: number;
  patientsCreatedToday: number;
  consultationsCreatedToday: number;
  lastResetTime: number;
  lastDayReset: string;
  suspiciousActivities: number;
}

/**
 * ⚠️ Anomalie détectée
 */
export interface SecurityAnomaly {
  id: string;
  type: 'rate_limit' | 'unusual_pattern' | 'location_change' | 'device_change' | 'time_anomaly';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  timestamp: Date;
  metadata: Record<string, any>;
}

// Stockage en mémoire
const usageStats: OfflineUsageStats = {
  operationsThisHour: 0,
  patientsCreatedToday: 0,
  consultationsCreatedToday: 0,
  lastResetTime: Date.now(),
  lastDayReset: new Date().toISOString().split('T')[0] || '',
  suspiciousActivities: 0,
};

const anomalyLog: SecurityAnomaly[] = [];

@Injectable()
export class OfflineSecurityService implements OnModuleInit {
  private readonly logger = new Logger(OfflineSecurityService.name);
  private readonly config: OfflineSecurityConfig;

  constructor(
    private configService: ConfigService,
    private connectionManager: ConnectionManagerService,
    private authService: AuthOfflineService,
  ) {
    // Configuration par défaut
    this.config = {
      maxOperationsPerHour: parseInt(this.configService.get<string>('OFFLINE_MAX_OPS_PER_HOUR') || '500', 10),
      maxPatientsPerDay: parseInt(this.configService.get<string>('OFFLINE_MAX_PATIENTS_PER_DAY') || '50', 10),
      maxConsultationsPerDay: parseInt(this.configService.get<string>('OFFLINE_MAX_CONSULTATIONS_PER_DAY') || '200', 10),
      maxOfflineDuration: parseInt(this.configService.get<string>('OFFLINE_MAX_DURATION_MS') || String(24 * 60 * 60 * 1000), 10),
      enablePeriodicSubscriptionCheck: this.configService.get<string>('OFFLINE_PERIODIC_SUB_CHECK') !== 'false',
      subscriptionCheckInterval: parseInt(this.configService.get<string>('OFFLINE_SUB_CHECK_INTERVAL') || String(4 * 60 * 60 * 1000), 10),
      enableAnomalyDetection: this.configService.get<string>('OFFLINE_ANOMALY_DETECTION') !== 'false',
    };
  }

  async onModuleInit(): Promise<void> {
    this.logger.log('🔐 Offline Security Service initialized');
    this.logger.log(`📊 Limits: ${this.config.maxOperationsPerHour} ops/hour, ${this.config.maxPatientsPerDay} patients/day`);
  }

  // ================================
  // 🚫 Limitation d'opérations
  // ================================

  /**
   * Vérifie si une opération est autorisée selon les limites
   */
  canPerformOperation(operationType: 'general' | 'patient' | 'consultation'): {
    allowed: boolean;
    reason?: string;
    remainingQuota?: number;
  } {
    this.resetCountersIfNeeded();

    // Vérifier la limite horaire générale
    if (usageStats.operationsThisHour >= this.config.maxOperationsPerHour) {
      return {
        allowed: false,
        reason: `Limite d'opérations atteinte (${this.config.maxOperationsPerHour}/heure). Réessayez plus tard.`,
        remainingQuota: 0,
      };
    }

    // Vérifier les limites spécifiques
    if (operationType === 'patient' && usageStats.patientsCreatedToday >= this.config.maxPatientsPerDay) {
      return {
        allowed: false,
        reason: `Limite de création de patients atteinte (${this.config.maxPatientsPerDay}/jour). Synchronisez pour continuer.`,
        remainingQuota: 0,
      };
    }

    if (operationType === 'consultation' && usageStats.consultationsCreatedToday >= this.config.maxConsultationsPerDay) {
      return {
        allowed: false,
        reason: `Limite de consultations atteinte (${this.config.maxConsultationsPerDay}/jour). Synchronisez pour continuer.`,
        remainingQuota: 0,
      };
    }

    // Calculer le quota restant
    let remaining = this.config.maxOperationsPerHour - usageStats.operationsThisHour;
    if (operationType === 'patient') {
      remaining = Math.min(remaining, this.config.maxPatientsPerDay - usageStats.patientsCreatedToday);
    } else if (operationType === 'consultation') {
      remaining = Math.min(remaining, this.config.maxConsultationsPerDay - usageStats.consultationsCreatedToday);
    }

    return { allowed: true, remainingQuota: remaining };
  }

  /**
   * Enregistre une opération effectuée
   */
  recordOperation(operationType: 'general' | 'patient' | 'consultation'): void {
    this.resetCountersIfNeeded();
    
    usageStats.operationsThisHour++;
    
    if (operationType === 'patient') {
      usageStats.patientsCreatedToday++;
    } else if (operationType === 'consultation') {
      usageStats.consultationsCreatedToday++;
    }

    // Détecter un usage anormal
    if (this.config.enableAnomalyDetection) {
      this.detectRateLimitAnomaly();
    }
  }

  /**
   * Réinitialise les compteurs si nécessaire
   */
  private resetCountersIfNeeded(): void {
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];

    // Reset horaire
    if (now - usageStats.lastResetTime >= 60 * 60 * 1000) {
      usageStats.operationsThisHour = 0;
      usageStats.lastResetTime = now;
    }

    // Reset journalier
    if (today !== usageStats.lastDayReset) {
      usageStats.patientsCreatedToday = 0;
      usageStats.consultationsCreatedToday = 0;
      usageStats.lastDayReset = today || '';
    }
  }

  // ================================
  // 🕵️ Détection d'anomalies
  // ================================

  /**
   * Détecte une anomalie de taux d'utilisation
   */
  private detectRateLimitAnomaly(): void {
    // Si plus de 80% du quota horaire est utilisé en moins de 15 minutes
    const timeSinceReset = Date.now() - usageStats.lastResetTime;
    const usageRatio = usageStats.operationsThisHour / this.config.maxOperationsPerHour;

    if (usageRatio > 0.8 && timeSinceReset < 15 * 60 * 1000) {
      this.logAnomaly({
        type: 'rate_limit',
        severity: 'high',
        message: `Usage anormalement élevé: ${usageStats.operationsThisHour} opérations en ${Math.round(timeSinceReset / 1000 / 60)} minutes`,
        metadata: {
          operations: usageStats.operationsThisHour,
          timeMinutes: Math.round(timeSinceReset / 1000 / 60),
          usageRatio,
        },
      });
    }
  }

  /**
   * Vérifie un changement de device suspect
   */
  checkDeviceChange(currentDeviceId: string, expectedDeviceId: string): boolean {
    if (currentDeviceId !== expectedDeviceId) {
      this.logAnomaly({
        type: 'device_change',
        severity: 'critical',
        message: 'Tentative d\'utilisation depuis un appareil différent',
        metadata: {
          currentDevice: currentDeviceId.substring(0, 8) + '...',
          expectedDevice: expectedDeviceId.substring(0, 8) + '...',
        },
      });
      return false;
    }
    return true;
  }

  /**
   * Vérifie une anomalie temporelle
   */
  checkTimeAnomaly(lastActivityTime: number): boolean {
    const now = Date.now();
    const timeDiff = Math.abs(now - lastActivityTime);

    // Si l'horloge semble avoir été manipulée (différence > 1 jour)
    if (timeDiff > 24 * 60 * 60 * 1000 && lastActivityTime > now) {
      this.logAnomaly({
        type: 'time_anomaly',
        severity: 'critical',
        message: 'Manipulation de l\'horloge système détectée',
        metadata: {
          systemTime: new Date(now).toISOString(),
          lastActivity: new Date(lastActivityTime).toISOString(),
          diffHours: Math.round(timeDiff / 1000 / 60 / 60),
        },
      });
      return false;
    }
    return true;
  }

  /**
   * Enregistre une anomalie
   */
  private logAnomaly(anomaly: Omit<SecurityAnomaly, 'id' | 'timestamp'>): void {
    const fullAnomaly: SecurityAnomaly = {
      ...anomaly,
      id: crypto.randomUUID(),
      timestamp: new Date(),
    };

    anomalyLog.push(fullAnomaly);
    usageStats.suspiciousActivities++;

    // Garder uniquement les 100 dernières anomalies
    if (anomalyLog.length > 100) {
      anomalyLog.shift();
    }

    this.logger.warn(`⚠️ Security anomaly detected: ${anomaly.type} - ${anomaly.message}`);
  }

  // ================================
  // 🔄 Vérification périodique
  // ================================

  /**
   * Vérification périodique de l'abonnement
   */
  @Cron(CronExpression.EVERY_4_HOURS)
  async periodicSubscriptionCheck(): Promise<void> {
    if (!this.config.enablePeriodicSubscriptionCheck) {
      return;
    }

    if (!this.connectionManager.isConnected()) {
      this.logger.debug('Skipping periodic subscription check: offline');
      return;
    }

    this.logger.log('🔄 Running periodic subscription verification');
    // La vérification sera faite par le guard lors de la prochaine requête
  }

  /**
   * Nettoyage périodique des tokens expirés
   */
  @Cron(CronExpression.EVERY_HOUR)
  async periodicTokenCleanup(): Promise<void> {
    try {
      const cleaned = await this.authService.cleanupExpiredTokens();
      if (cleaned > 0) {
        this.logger.log(`🧹 Cleaned ${cleaned} expired tokens`);
      }
    } catch (error) {
      this.logger.error('Error during token cleanup:', error);
    }
  }

  // ================================
  // 📊 API de monitoring
  // ================================

  /**
   * Récupère les statistiques d'utilisation
   */
  getUsageStats(): OfflineUsageStats {
    this.resetCountersIfNeeded();
    return { ...usageStats };
  }

  /**
   * Récupère les anomalies récentes
   */
  getRecentAnomalies(limit: number = 20): SecurityAnomaly[] {
    return anomalyLog.slice(-limit);
  }

  /**
   * Récupère la configuration de sécurité
   */
  getSecurityConfig(): OfflineSecurityConfig {
    return { ...this.config };
  }

  /**
   * Vérifie si le mode offline est encore autorisé
   */
  isOfflineModeAllowed(): { allowed: boolean; reason?: string; remainingTime?: number } {
    const offlineDuration = this.connectionManager.getOfflineDuration();

    if (offlineDuration >= this.config.maxOfflineDuration) {
      return {
        allowed: false,
        reason: 'Mode offline expiré. Veuillez vous reconnecter.',
        remainingTime: 0,
      };
    }

    // Vérifier les anomalies critiques
    const criticalAnomalies = anomalyLog.filter(
      (a) => a.severity === 'critical' && Date.now() - a.timestamp.getTime() < 60 * 60 * 1000,
    );

    if (criticalAnomalies.length >= 3) {
      return {
        allowed: false,
        reason: 'Activités suspectes détectées. Veuillez vous reconnecter.',
        remainingTime: 0,
      };
    }

    return {
      allowed: true,
      remainingTime: this.config.maxOfflineDuration - offlineDuration,
    };
  }
}

