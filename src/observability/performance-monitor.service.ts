import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { RedisCacheService } from '../cache/redis-cache.service';
import { AuditLog } from '../audit/audit.entity';

export interface PerformanceMetrics {
  timestamp: Date;
  requestCount: number;
  averageResponseTime: number;
  errorRate: number;
  memoryUsage: number;
  cpuUsage: number;
  databaseConnections: number;
  cacheHitRate: number;
  slowQueries: number;
  securityEvents: number;
}

export interface AlertThresholds {
  responseTimeMs: number;
  errorRatePercent: number;
  memoryUsagePercent: number;
  cpuUsagePercent: number;
  slowQueriesCount: number;
}

@Injectable()
export class PerformanceMonitorService {
  private readonly logger = new Logger(PerformanceMonitorService.name);
  private readonly metrics: PerformanceMetrics[] = [];
  private readonly maxMetricsHistory = 1000;
  private readonly alertThresholds: AlertThresholds = {
    responseTimeMs: 1000,
    errorRatePercent: 5,
    memoryUsagePercent: 80,
    cpuUsagePercent: 80,
    slowQueriesCount: 10,
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly cacheService: RedisCacheService,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  /**
   * Enregistre une métrique de performance
   */
  async recordMetric(metric: Partial<PerformanceMetrics>): Promise<void> {
    const fullMetric: PerformanceMetrics = {
      timestamp: new Date(),
      requestCount: 0,
      averageResponseTime: 0,
      errorRate: 0,
      memoryUsage: 0,
      cpuUsage: 0,
      databaseConnections: 0,
      cacheHitRate: 0,
      slowQueries: 0,
      securityEvents: 0,
      ...metric,
    };

    this.metrics.push(fullMetric);

    // Limiter l'historique
    if (this.metrics.length > this.maxMetricsHistory) {
      this.metrics.shift();
    }

    // Vérifier les alertes
    await this.checkAlerts(fullMetric);

    // Mettre en cache les métriques récentes
    await this.cacheService.set(
      'performance:latest',
      fullMetric,
      { ttl: 300 }
    );
  }

  /**
   * Enregistre une requête HTTP
   */
  async recordHttpRequest(
    method: string,
    path: string,
    statusCode: number,
    responseTime: number,
    ip: string,
  ): Promise<void> {
    const isError = statusCode >= 400;
    const isSlow = responseTime > this.alertThresholds.responseTimeMs;

    await this.recordMetric({
      requestCount: 1,
      averageResponseTime: responseTime,
      errorRate: isError ? 1 : 0,
      slowQueries: isSlow ? 1 : 0,
    });

    // Log détaillé pour les requêtes lentes ou en erreur
    if (isSlow) {
      this.logger.warn(`Requête lente détectée: ${method} ${path} - ${responseTime}ms`);
    }

    if (isError) {
      this.logger.error(`Erreur HTTP: ${method} ${path} - ${statusCode} - ${responseTime}ms`);
    }
  }

  /**
   * Enregistre une requête de base de données
   */
  async recordDatabaseQuery(
    query: string,
    duration: number,
    success: boolean,
  ): Promise<void> {
    const isSlow = duration > this.alertThresholds.responseTimeMs;

    if (isSlow) {
      this.logger.warn(`Requête DB lente: ${duration}ms - ${query.substring(0, 100)}...`);
    }

    if (!success) {
      this.logger.error(`Erreur DB: ${duration}ms - ${query.substring(0, 100)}...`);
    }

    await this.recordMetric({
      slowQueries: isSlow ? 1 : 0,
    });
  }

  /**
   * Enregistre un événement de sécurité
   */
  async recordSecurityEvent(
    eventType: string,
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    details: Record<string, any>,
  ): Promise<void> {
    this.logger.log(`Événement sécurité ${severity}: ${eventType}`, details);

    if (severity === 'HIGH' || severity === 'CRITICAL') {
      this.logger.warn(`🚨 ALERTE SÉCURITÉ ${severity}: ${eventType}`, details);
    }

    await this.recordMetric({
      securityEvents: 1,
    });
  }

  /**
   * Obtient les métriques de performance
   */
  async getPerformanceMetrics(
    timeRange: '1h' | '24h' | '7d' = '1h',
  ): Promise<PerformanceMetrics[]> {
    const now = new Date();
    let cutoffTime: Date;

    switch (timeRange) {
      case '1h':
        cutoffTime = new Date(now.getTime() - 60 * 60 * 1000);
        break;
      case '24h':
        cutoffTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case '7d':
        cutoffTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      default:
        cutoffTime = new Date(now.getTime() - 60 * 60 * 1000);
    }

    return this.metrics.filter(metric => metric.timestamp >= cutoffTime);
  }

  /**
   * Obtient l'historique des métriques
   */
  async getMetricsHistory(limit: number = 100): Promise<PerformanceMetrics[]> {
    return this.metrics.slice(-limit);
  }

  /**
   * Obtient un résumé des métriques pour une période donnée
   */
  async getMetricsSummary(hours: number = 24): Promise<{
    totalRequests: number;
    averageResponseTime: number;
    errorRate: number;
    slowQueries: number;
    securityEvents: number;
    cacheHitRate: number;
    memoryUsage: number;
    cpuUsage: number;
  }> {
    try {
      const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      // Récupérer les métriques depuis les logs d'audit réels
      const logs = await this.auditLogRepository.find({
        where: {
          createdAt: MoreThan(cutoffTime),
        },
      });

      if (logs.length === 0) {
        return {
          totalRequests: 0,
          averageResponseTime: 0,
          errorRate: 0,
          slowQueries: 0,
          securityEvents: 0,
          cacheHitRate: 0,
          memoryUsage: 0,
          cpuUsage: 0,
        };
      }

      // Calculer les métriques depuis les logs réels
      const totalRequests = logs.length;
      const errorLogs = logs.filter(l => !l.success);
      const slowQueries = logs.filter(l => l.responseTime && l.responseTime > 1000).length;
      const securityEvents = logs.filter(l => 
        !l.success && 
        (l.metadata?.statusCode === 401 || l.metadata?.statusCode === 403)
      ).length;

      const logsWithResponseTime = logs.filter(l => l.responseTime);
      const totalResponseTime = logsWithResponseTime.reduce((sum, l) => sum + (l.responseTime || 0), 0);

      // Obtenir les métriques système actuelles
      const memUsage = process.memoryUsage();
      const memoryUsagePercent = memUsage.heapTotal > 0 
        ? (memUsage.heapUsed / memUsage.heapTotal) * 100 
        : 0;

      return {
        totalRequests,
        averageResponseTime: logsWithResponseTime.length > 0 
          ? totalResponseTime / logsWithResponseTime.length 
          : 0,
        errorRate: totalRequests > 0 ? (errorLogs.length / totalRequests) * 100 : 0,
        slowQueries,
        securityEvents,
        cacheHitRate: 0, // À implémenter si vous avez un cache
        memoryUsage: memoryUsagePercent,
        cpuUsage: 0, // Nécessite un monitoring CPU plus avancé
      };
    } catch (error) {
      this.logger.error('Failed to get metrics summary', error);
      return {
        totalRequests: 0,
        averageResponseTime: 0,
        errorRate: 0,
        slowQueries: 0,
        securityEvents: 0,
        cacheHitRate: 0,
        memoryUsage: 0,
        cpuUsage: 0,
      };
    }
  }

  /**
   * Obtient les statistiques agrégées
   */
  async getAggregatedStats(timeRange: '1h' | '24h' | '7d' = '1h'): Promise<{
    totalRequests: number;
    averageResponseTime: number;
    errorRate: number;
    slowQueries: number;
    securityEvents: number;
    cacheHitRate: number;
  }> {
    const metrics = await this.getPerformanceMetrics(timeRange);

    if (metrics.length === 0) {
      return {
        totalRequests: 0,
        averageResponseTime: 0,
        errorRate: 0,
        slowQueries: 0,
        securityEvents: 0,
        cacheHitRate: 0,
      };
    }

    const totalRequests = metrics.reduce((sum, m) => sum + m.requestCount, 0);
    const totalResponseTime = metrics.reduce((sum, m) => sum + m.averageResponseTime, 0);
    const totalErrors = metrics.reduce((sum, m) => sum + m.errorRate, 0);
    const totalSlowQueries = metrics.reduce((sum, m) => sum + m.slowQueries, 0);
    const totalSecurityEvents = metrics.reduce((sum, m) => sum + m.securityEvents, 0);
    const totalCacheHitRate = metrics.reduce((sum, m) => sum + m.cacheHitRate, 0);

    return {
      totalRequests,
      averageResponseTime: totalRequests > 0 ? totalResponseTime / totalRequests : 0,
      errorRate: totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0,
      slowQueries: totalSlowQueries,
      securityEvents: totalSecurityEvents,
      cacheHitRate: metrics.length > 0 ? totalCacheHitRate / metrics.length : 0,
    };
  }

  /**
   * Vérifie les seuils d'alerte
   */
  private async checkAlerts(metric: PerformanceMetrics): Promise<void> {
    const alerts: string[] = [];

    if (metric.averageResponseTime > this.alertThresholds.responseTimeMs) {
      alerts.push(`Temps de réponse élevé: ${metric.averageResponseTime}ms`);
    }

    if (metric.errorRate > this.alertThresholds.errorRatePercent) {
      alerts.push(`Taux d'erreur élevé: ${metric.errorRate}%`);
    }

    if (metric.memoryUsage > this.alertThresholds.memoryUsagePercent) {
      alerts.push(`Utilisation mémoire élevée: ${metric.memoryUsage}%`);
    }

    if (metric.cpuUsage > this.alertThresholds.cpuUsagePercent) {
      alerts.push(`Utilisation CPU élevée: ${metric.cpuUsage}%`);
    }

    if (metric.slowQueries > this.alertThresholds.slowQueriesCount) {
      alerts.push(`Nombre de requêtes lentes élevé: ${metric.slowQueries}`);
    }

    if (alerts.length > 0) {
      this.logger.warn(`🚨 ALERTES PERFORMANCE: ${alerts.join(', ')}`);
      
      // Envoyer une alerte (email, Slack, etc.)
      await this.sendAlert(alerts);
    }
  }

  /**
   * Envoie une alerte
   */
  private async sendAlert(alerts: string[]): Promise<void> {
    // Ici, vous pouvez implémenter l'envoi d'alertes
    // Email, Slack, webhook, etc.
    
    const alertMessage = {
      timestamp: new Date().toISOString(),
      type: 'PERFORMANCE_ALERT',
      alerts,
      environment: this.configService.get('NODE_ENV'),
    };

    // Mettre en cache l'alerte pour historique
    await this.cacheService.set(
      `alert:${Date.now()}`,
      alertMessage,
      { ttl: 86400 } // 24 heures
    );

    this.logger.error('ALERTE PERFORMANCE ENVOYÉE:', alertMessage);
  }

  /**
   * Obtient les requêtes les plus lentes
   */
  async getSlowQueries(limit: number = 10): Promise<Array<{
    query: string;
    duration: number;
    timestamp: Date;
  }>> {
    try {
      // Récupérer les logs avec responseTime > 1000ms (1 seconde)
      const slowLogs = await this.auditLogRepository.find({
        where: {
          responseTime: MoreThan(1000),
          success: true, // Seulement les requêtes réussies mais lentes
        },
        order: {
          responseTime: 'DESC',
          createdAt: 'DESC',
        },
        take: limit,
      });

      return slowLogs.map(log => ({
        query: `${log.httpMethod} ${log.endpoint}`,
        duration: log.responseTime || 0,
        timestamp: log.createdAt,
      }));
    } catch (error) {
      this.logger.error('Failed to get slow queries', error);
      return [];
    }
  }

  /**
   * Obtient les erreurs récentes
   */
  async getRecentErrors(limit: number = 10): Promise<Array<{
    error: string;
    timestamp: Date;
    context: Record<string, any>;
  }>> {
    try {
      // Récupérer les logs d'erreur (success = false)
      const errorLogs = await this.auditLogRepository.find({
        where: {
          success: false,
        },
        order: {
          createdAt: 'DESC',
        },
        take: limit,
      });

      return errorLogs.map(log => ({
        error: log.errorMessage || `${log.action} ${log.resourceType} failed`,
        timestamp: log.createdAt,
        context: {
          endpoint: log.endpoint,
          httpMethod: log.httpMethod,
          resourceType: log.resourceType,
          resourceId: log.resourceId,
          metadata: log.metadata,
          ipAddress: log.ipAddress,
          userAgent: log.userAgent,
        },
      }));
    } catch (error) {
      this.logger.error('Failed to get recent errors', error);
      return [];
    }
  }

  /**
   * Obtient les événements de sécurité récents
   */
  async getRecentSecurityEvents(limit: number = 10): Promise<Array<{
    eventType: string;
    severity: string;
    timestamp: Date;
    details: Record<string, any>;
  }>> {
    try {
      // Récupérer les événements de sécurité depuis les logs d'audit
      // On considère comme événements de sécurité :
      // - Les tentatives d'accès non autorisées (erreurs 401, 403)
      // - Les actions DELETE sur des ressources sensibles
      // - Les erreurs avec des codes de statut de sécurité
      const securityLogs = await this.auditLogRepository
        .createQueryBuilder('log')
        .where('log.success = :success', { success: false })
        .andWhere(
          '(log.metadata->>\'statusCode\')::int IN (401, 403) OR ' +
          'log.action = :deleteAction OR ' +
          'log.errorMessage LIKE :unauthorized OR ' +
          'log.errorMessage LIKE :forbidden',
          {
            deleteAction: 'DELETE',
            unauthorized: '%unauthorized%',
            forbidden: '%forbidden%',
          }
        )
        .orderBy('log.createdAt', 'DESC')
        .take(limit)
        .getMany();

      return securityLogs.map(log => {
        // Déterminer la sévérité basée sur le type d'événement
        let severity: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
        const statusCode = log.metadata?.statusCode;
        
        if (statusCode === 401) {
          severity = 'MEDIUM';
        } else if (statusCode === 403 || log.action === 'DELETE') {
          severity = 'HIGH';
        }

        // Déterminer le type d'événement
        let eventType = 'SECURITY_EVENT';
        if (statusCode === 401) {
          eventType = 'UNAUTHORIZED_ACCESS_ATTEMPT';
        } else if (statusCode === 403) {
          eventType = 'FORBIDDEN_ACCESS_ATTEMPT';
        } else if (log.action === 'DELETE') {
          eventType = 'DELETE_OPERATION';
        }

        return {
          eventType,
          severity,
          timestamp: log.createdAt,
          details: {
            endpoint: log.endpoint,
            httpMethod: log.httpMethod,
            resourceType: log.resourceType,
            resourceId: log.resourceId,
            errorMessage: log.errorMessage,
            ipAddress: log.ipAddress,
            userAgent: log.userAgent,
            userId: log.userId,
            membershipId: log.membershipId,
            metadata: log.metadata,
          },
        };
      });
    } catch (error) {
      this.logger.error('Failed to get recent security events', error);
      return [];
    }
  }

  /**
   * Nettoie les anciennes métriques
   */
  async cleanupOldMetrics(): Promise<void> {
    const cutoffTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 jours
    const initialLength = this.metrics.length;
    
    // Garder seulement les métriques des 7 derniers jours
    const filteredMetrics = this.metrics.filter(metric => metric.timestamp >= cutoffTime);
    
    this.metrics.length = 0;
    this.metrics.push(...filteredMetrics);

    const removedCount = initialLength - this.metrics.length;
    if (removedCount > 0) {
      this.logger.log(`Nettoyage métriques: ${removedCount} anciennes métriques supprimées`);
    }
  }

  /**
   * Obtient l'état de santé du système
   */
  async getSystemHealth(): Promise<{
    status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
    checks: Record<string, boolean>;
    metrics: PerformanceMetrics;
  }> {
    try {
      // Récupérer les métriques récentes depuis les logs (dernières 24h)
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recentLogs = await this.auditLogRepository.find({
        where: {
          createdAt: MoreThan(cutoffTime),
        },
      });

      // Calculer les métriques depuis les logs réels
      const totalRequests = recentLogs.length;
      const errorLogs = recentLogs.filter(l => !l.success);
      const logsWithResponseTime = recentLogs.filter(l => l.responseTime);
      const totalResponseTime = logsWithResponseTime.reduce((sum, l) => sum + (l.responseTime || 0), 0);
      const averageResponseTime = logsWithResponseTime.length > 0 
        ? totalResponseTime / logsWithResponseTime.length 
        : 0;
      const errorRate = totalRequests > 0 ? (errorLogs.length / totalRequests) * 100 : 0;
      const slowQueries = recentLogs.filter(l => l.responseTime && l.responseTime > 1000).length;

      // Obtenir les métriques système actuelles
      const memUsage = process.memoryUsage();
      const memoryUsagePercent = memUsage.heapTotal > 0 
        ? (memUsage.heapUsed / memUsage.heapTotal) * 100 
        : 0;

      const latestMetric: PerformanceMetrics = {
        timestamp: new Date(),
        requestCount: totalRequests,
        averageResponseTime,
        errorRate,
        memoryUsage: memoryUsagePercent,
        cpuUsage: 0, // Nécessite un monitoring CPU plus avancé
        databaseConnections: 0, // À implémenter si nécessaire
        cacheHitRate: 0,
        slowQueries,
        securityEvents: recentLogs.filter(l => 
          !l.success && 
          (l.metadata?.statusCode === 401 || l.metadata?.statusCode === 403)
        ).length,
      };

      const checks = {
        responseTime: averageResponseTime < this.alertThresholds.responseTimeMs,
        errorRate: errorRate < this.alertThresholds.errorRatePercent,
        memoryUsage: memoryUsagePercent < this.alertThresholds.memoryUsagePercent,
        cpuUsage: true, // Toujours OK pour l'instant
        slowQueries: slowQueries < this.alertThresholds.slowQueriesCount,
        database: true, // Vérifier la connexion DB si nécessaire
      };

      const allChecksPass = Object.values(checks).every(check => check);
      const someChecksFail = Object.values(checks).some(check => !check);

      let status: 'HEALTHY' | 'WARNING' | 'CRITICAL' = 'HEALTHY';
      if (someChecksFail) {
        status = 'WARNING';
      }
      if (errorRate > 20 || averageResponseTime > 5000) {
        status = 'CRITICAL';
      }

      return {
        status,
        checks,
        metrics: latestMetric,
      };
    } catch (error) {
      this.logger.error('Failed to get system health', error);
      // Retourner un état critique en cas d'erreur
      return {
        status: 'CRITICAL',
        checks: {
          responseTime: false,
          errorRate: false,
          memoryUsage: false,
          cpuUsage: false,
          slowQueries: false,
          database: false,
        },
        metrics: {
          timestamp: new Date(),
          requestCount: 0,
          averageResponseTime: 0,
          errorRate: 100,
          memoryUsage: 0,
          cpuUsage: 0,
          databaseConnections: 0,
          cacheHitRate: 0,
          slowQueries: 0,
          securityEvents: 0,
        },
      };
    }
  }
} 