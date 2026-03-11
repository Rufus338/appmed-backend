import { Injectable, Logger } from '@nestjs/common';
import { HealthCheckService, HealthIndicatorResult } from '@nestjs/terminus';
import { DatabaseHealthIndicator } from './indicators/database.health';
import { RedisHealthIndicator } from './indicators/redis.health';
import { DiskHealthIndicator } from './indicators/disk.health';
import { MemoryHealthIndicator } from './indicators/memory.health';
import { EmailHealthIndicator } from './indicators/email.health';
import { SecurityHealthIndicator } from './indicators/security.health';

export interface HealthCheckOptions {
  includeDetailed?: boolean;
  timeout?: number;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
    private readonly redis: RedisHealthIndicator,
    private readonly disk: DiskHealthIndicator,
    private readonly memory: MemoryHealthIndicator,
    private readonly email: EmailHealthIndicator,
    private readonly security: SecurityHealthIndicator,
  ) {}

  /**
   * Effectue une vérification de santé complète
   */
  async performCompleteHealthCheck(
    options: HealthCheckOptions = {},
  ): Promise<any> {
    const { includeDetailed = false, timeout = 30000 } = options;

    try {
      const checks = [
        // Vérifications essentielles
        () => this.database.checkDatabasePerformance('database-performance'),
        () => this.redis.checkRedisConnection('redis-connection'),

        // Vérifications système
        () => this.disk.checkDiskUsage('disk-usage'),
        () => this.memory.checkMemoryUsage('memory-usage'),

        // Vérifications services
        () => this.email.checkEmailService('email-service'),
      ];

      if (includeDetailed) {
        checks.push(
          // Vérifications détaillées
          () => this.database.checkDatabaseConnections('database-connections'),
          () => this.database.checkDatabaseSize('database-size'),
          () => this.redis.checkRedisMemory('redis-memory'),
          () => this.redis.checkRedisPerformance('redis-performance'),
          () => this.disk.checkDiskIO('disk-io'),
          () => this.memory.checkCPUUsage('cpu-usage'),
          () => this.memory.checkMemoryLeak('memory-leak'),
          () => this.email.checkEmailConfiguration('email-configuration'),
          () => this.security.checkSecurityHeaders('security-headers'),
          () => this.security.checkAuthTokens('auth-tokens'),
        );
      }

      // Exécute les vérifications avec timeout
      const result = await Promise.race([
        this.health.check(checks),
        this.createTimeoutPromise(timeout),
      ]);

      return result;
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('Health check failed', errorMessage);
      throw error;
    }
  }

  /**
   * Vérification de santé rapide pour les readiness/liveness probes
   */
  async performQuickHealthCheck(): Promise<any> {
    try {
      return await this.health.check([
        () => this.database.checkDatabasePerformance('database'),
        () => this.redis.checkRedisConnection('redis'),
      ]);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('Quick health check failed', errorMessage);
      throw error;
    }
  }

  /**
   * Vérification de santé par catégorie
   */
  async performCategoryHealthCheck(category: string): Promise<any> {
    const checks: (() => Promise<HealthIndicatorResult>)[] = [];

    switch (category.toLowerCase()) {
      case 'database':
        checks.push(
          () => this.database.checkDatabasePerformance('database-performance'),
          () => this.database.checkDatabaseConnections('database-connections'),
          () => this.database.checkDatabaseSize('database-size'),
        );
        break;

      case 'redis':
        checks.push(
          () => this.redis.checkRedisConnection('redis-connection'),
          () => this.redis.checkRedisMemory('redis-memory'),
          () => this.redis.checkRedisPerformance('redis-performance'),
        );
        break;

      case 'system':
        checks.push(
          () => this.disk.checkDiskUsage('disk-usage'),
          () => this.disk.checkDiskIO('disk-io'),
          () => this.memory.checkMemoryUsage('memory-usage'),
          () => this.memory.checkCPUUsage('cpu-usage'),
        );
        break;

      case 'email':
        checks.push(
          () => this.email.checkEmailService('email-service'),
          () => this.email.checkEmailConfiguration('email-configuration'),
        );
        break;

      case 'security':
        checks.push(
          () => this.security.checkSecurityHeaders('security-headers'),
          () => this.security.checkAuthTokens('auth-tokens'),
          () => this.security.checkRateLimiting('rate-limiting'),
        );
        break;

      default:
        throw new Error(`Unknown health check category: ${category}`);
    }

    try {
      return await this.health.check(checks);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(
        `Health check failed for category ${category}`,
        errorMessage,
      );
      throw error;
    }
  }

  /**
   * Obtient un résumé de l'état de santé
   */
  async getHealthSummary(): Promise<{
    status: 'healthy' | 'unhealthy' | 'degraded';
    summary: Record<string, any>;
    recommendations: string[];
  }> {
    try {
      const result = await this.performCompleteHealthCheck({
        includeDetailed: true,
      });

      const services = Object.keys(result.details || {});
      const healthyServices = services.filter(
        (service) => result.details[service]?.status === 'up',
      );
      const unhealthyServices = services.filter(
        (service) => result.details[service]?.status === 'down',
      );

      let status: 'healthy' | 'unhealthy' | 'degraded';
      if (unhealthyServices.length === 0) {
        status = 'healthy';
      } else if (unhealthyServices.length >= services.length / 2) {
        status = 'unhealthy';
      } else {
        status = 'degraded';
      }

      const recommendations: string[] = [];

      // Collecte les recommandations des services
      Object.values(result.details || {}).forEach((detail: any) => {
        if (detail.recommendation) {
          recommendations.push(detail.recommendation);
        }
      });

      return {
        status,
        summary: {
          totalServices: services.length,
          healthyServices: healthyServices.length,
          unhealthyServices: unhealthyServices.length,
          healthyPercentage: Math.round(
            (healthyServices.length / services.length) * 100,
          ),
          lastCheck: new Date().toISOString(),
        },
        recommendations: [...new Set(recommendations)], // Supprime les doublons
      };
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('Health summary generation failed', errorMessage);

      return {
        status: 'unhealthy',
        summary: {
          error: errorMessage,
          lastCheck: new Date().toISOString(),
        },
        recommendations: ['Fix health check system errors'],
      };
    }
  }

  /**
   * Crée une promesse de timeout
   */
  private createTimeoutPromise(timeout: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Health check timeout after ${timeout}ms`));
      }, timeout);
    });
  }
}
