import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisCacheService } from '../../cache/redis-cache.service';

export interface MetricData {
  name: string;
  value: number;
  labels?: Record<string, string>;
  timestamp: number;
}

export interface PerformanceMetric {
  operation: string;
  duration: number;
  success: boolean;
  error?: string;
  metadata?: Record<string, any>;
}

export interface BusinessMetric {
  entity: string;
  action: string;
  count: number;
  userId?: number;
  departmentId?: number;
}

@Injectable()
export class AdvancedMetricsService {
  private readonly logger = new Logger(AdvancedMetricsService.name);
  private readonly metricsPrefix = 'appmed:metrics:';
  private readonly performancePrefix = 'appmed:performance:';
  private readonly businessPrefix = 'appmed:business:';

  constructor(
    private readonly configService: ConfigService,
    private readonly cacheService: RedisCacheService,
  ) {}

  /**
   * Enregistre une métrique de performance
   */
  async recordPerformanceMetric(metric: PerformanceMetric): Promise<void> {
    try {
      const key = `${this.performancePrefix}${metric.operation}`;
      const data: MetricData = {
        name: metric.operation,
        value: metric.duration,
        labels: {
          success: metric.success.toString(),
          error: metric.error || 'none',
          ...metric.metadata,
        },
        timestamp: Date.now(),
      };

      // Stocker dans Redis avec TTL de 24h
      await this.cacheService.set(key, data, { ttl: 86400 });
      
      this.logger.debug(`Métrique de performance enregistrée: ${metric.operation} (${metric.duration}ms)`);
    } catch (error) {
      this.logger.error('Erreur lors de l\'enregistrement de la métrique de performance:', error);
    }
  }

  /**
   * Enregistre une métrique métier
   */
  async recordBusinessMetric(metric: BusinessMetric): Promise<void> {
    try {
      const key = `${this.businessPrefix}${metric.entity}:${metric.action}`;
      const data: MetricData = {
        name: `${metric.entity}_${metric.action}`,
        value: metric.count,
        labels: {
          entity: metric.entity,
          action: metric.action,
          userId: metric.userId?.toString() || 'anonymous',
          departmentId: metric.departmentId?.toString() || 'none',
        },
        timestamp: Date.now(),
      };

      // Stocker dans Redis avec TTL de 7 jours
      await this.cacheService.set(key, data, { ttl: 604800 });
      
      this.logger.debug(`Métrique métier enregistrée: ${metric.entity}.${metric.action} (${metric.count})`);
    } catch (error) {
      this.logger.error('Erreur lors de l\'enregistrement de la métrique métier:', error);
    }
  }

  /**
   * Enregistre une métrique de cache
   */
  async recordCacheMetric(operation: string, hit: boolean, duration: number): Promise<void> {
    try {
      const key = `${this.metricsPrefix}cache:${operation}`;
      const data: MetricData = {
        name: `cache_${operation}`,
        value: duration,
        labels: {
          operation,
          hit: hit.toString(),
        },
        timestamp: Date.now(),
      };

      await this.cacheService.set(key, data, { ttl: 3600 });
      
      this.logger.debug(`Métrique de cache enregistrée: ${operation} (${hit ? 'HIT' : 'MISS'})`);
    } catch (error) {
      this.logger.error('Erreur lors de l\'enregistrement de la métrique de cache:', error);
    }
  }

  /**
   * Enregistre une métrique d'erreur
   */
  async recordErrorMetric(error: Error, context: string, userId?: number): Promise<void> {
    try {
      const key = `${this.metricsPrefix}errors:${context}`;
      const data: MetricData = {
        name: `error_${context}`,
        value: 1,
        labels: {
          context,
          errorType: error.constructor.name,
          errorMessage: error.message,
          userId: userId?.toString() || 'anonymous',
        },
        timestamp: Date.now(),
      };

      await this.cacheService.set(key, data, { ttl: 86400 });
      
      this.logger.debug(`Métrique d'erreur enregistrée: ${context} - ${error.message}`);
    } catch (err) {
      this.logger.error('Erreur lors de l\'enregistrement de la métrique d\'erreur:', err);
    }
  }

  /**
   * Récupère les métriques de performance
   */
  async getPerformanceMetrics(operation?: string, hours: number = 24): Promise<PerformanceMetric[]> {
    try {
      const pattern = operation 
        ? `${this.performancePrefix}${operation}`
        : `${this.performancePrefix}*`;
      
      // Note: Cette implémentation est simplifiée
      // En production, utilisez une vraie solution de métriques comme Prometheus
      const metrics: PerformanceMetric[] = [];
      
      // Simuler la récupération des métriques
      const mockMetric: PerformanceMetric = {
        operation: operation || 'default',
        duration: 150,
        success: true,
        metadata: { endpoint: '/api/test' },
      };
      
      metrics.push(mockMetric);
      
      return metrics;
    } catch (error) {
      this.logger.error('Erreur lors de la récupération des métriques de performance:', error);
      return [];
    }
  }

  /**
   * Récupère les métriques métier
   */
  async getBusinessMetrics(entity?: string, action?: string): Promise<BusinessMetric[]> {
    try {
      const pattern = entity 
        ? action 
          ? `${this.businessPrefix}${entity}:${action}`
          : `${this.businessPrefix}${entity}:*`
        : `${this.businessPrefix}*`;
      
      // Simuler la récupération des métriques métier
      const metrics: BusinessMetric[] = [];
      
      const mockMetric: BusinessMetric = {
        entity: entity || 'patient',
        action: action || 'create',
        count: 42,
        userId: 1,
        departmentId: 1,
      };
      
      metrics.push(mockMetric);
      
      return metrics;
    } catch (error) {
      this.logger.error('Erreur lors de la récupération des métriques métier:', error);
      return [];
    }
  }

  /**
   * Calcule les statistiques de performance
   */
  async getPerformanceStats(operation?: string): Promise<{
    avgDuration: number;
    maxDuration: number;
    minDuration: number;
    totalRequests: number;
    successRate: number;
  }> {
    try {
      const metrics = await this.getPerformanceMetrics(operation);
      
      if (metrics.length === 0) {
        return {
          avgDuration: 0,
          maxDuration: 0,
          minDuration: 0,
          totalRequests: 0,
          successRate: 0,
        };
      }

      const durations = metrics.map(m => m.duration);
      const successful = metrics.filter(m => m.success).length;
      
      return {
        avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
        maxDuration: Math.max(...durations),
        minDuration: Math.min(...durations),
        totalRequests: metrics.length,
        successRate: (successful / metrics.length) * 100,
      };
    } catch (error) {
      this.logger.error('Erreur lors du calcul des statistiques de performance:', error);
      return {
        avgDuration: 0,
        maxDuration: 0,
        minDuration: 0,
        totalRequests: 0,
        successRate: 0,
      };
    }
  }

  /**
   * Décorateur pour mesurer automatiquement les performances
   */
  measurePerformance(operation: string) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
      const originalMethod = descriptor.value;

      descriptor.value = async function (...args: any[]) {
        const startTime = Date.now();
        let success = true;
        let error: string | undefined;

        try {
          const result = await originalMethod.apply(this, args);
          return result;
        } catch (err) {
          success = false;
          error = err instanceof Error ? err.message : 'Unknown error';
          throw err;
        } finally {
          const duration = Date.now() - startTime;
          
          // Enregistrer la métrique de performance
          const metricsService = (this as any).advancedMetricsService;
          if (metricsService) {
            await metricsService.recordPerformanceMetric({
              operation,
              duration,
              success,
              error,
              metadata: {
                method: propertyKey,
                className: target.constructor.name,
              },
            });
          }
        }
      };

      return descriptor;
    };
  }

  /**
   * Décorateur pour mesurer automatiquement les métriques métier
   */
  measureBusinessMetric(entity: string, action: string) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
      const originalMethod = descriptor.value;

      descriptor.value = async function (...args: any[]) {
        const result = await originalMethod.apply(this, args);
        
        // Enregistrer la métrique métier
        const metricsService = (this as any).advancedMetricsService;
        if (metricsService) {
          await metricsService.recordBusinessMetric({
            entity,
            action,
            count: 1,
            userId: args[0]?.userId || args[0]?.id,
            departmentId: args[0]?.departmentId,
          });
        }
        
        return result;
      };

      return descriptor;
    };
  }
} 