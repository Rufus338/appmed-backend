import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';

// Imports optionnels avec fallback
let InjectRedis: any;
let Redis: any;

try {
  const redisModule = require('@liaoliaots/nestjs-redis');
  const ioredisModule = require('ioredis');
  InjectRedis = redisModule.InjectRedis;
  Redis = ioredisModule.default || ioredisModule;
} catch {
  // Modules Redis non disponibles
  InjectRedis = null;
  Redis = null;
}

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(RedisHealthIndicator.name);
  private redis: any;

  constructor(@Optional() redis?: any) {
    super();
    this.redis = redis;
  }

  /**
   * Créer un résultat de status de santé
   */
  private createStatus(
    key: string,
    isHealthy: boolean,
    data?: Record<string, any>,
  ): HealthIndicatorResult {
    const status = isHealthy ? 'up' : 'down';
    return {
      [key]: {
        status,
        ...data,
      },
    };
  }

  /**
   * Vérifie la connexion Redis
   */
  async checkRedisConnection(key: string): Promise<HealthIndicatorResult> {
    if (!this.redis || !Redis) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Redis is not configured or modules not available',
        recommendation:
          'Install @liaoliaots/nestjs-redis and ioredis if Redis is needed',
      });
    }

    try {
      const start = Date.now();
      await this.redis.ping();
      const responseTime = Date.now() - start;

      return this.createStatus(key, true, {
        status: 'connected',
        responseTime: `${responseTime}ms`,
        host: this.redis.options?.host || 'unknown',
        port: this.redis.options?.port || 'unknown',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new HealthCheckError(
        'Redis connection failed',
        this.createStatus(key, false, { error: errorMessage }),
      );
    }
  }

  /**
   * Vérifie l'utilisation mémoire de Redis
   */
  async checkRedisMemory(key: string): Promise<HealthIndicatorResult> {
    if (!this.redis || !Redis) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Redis memory check skipped - Redis not configured',
      });
    }

    try {
      const stats = await this.redis.info('memory');

      // Parser les statistiques mémoire
      const memoryStats = this.parseRedisInfo(stats);
      const usedMemory = parseInt(memoryStats.used_memory || '0');
      const maxMemory = parseInt(memoryStats.maxmemory || '0');

      const isHealthy = maxMemory === 0 || usedMemory < maxMemory * 0.8;

      return this.createStatus(key, isHealthy, {
        usedMemory: this.formatBytes(usedMemory),
        maxMemory: maxMemory > 0 ? this.formatBytes(maxMemory) : 'unlimited',
        usagePercent:
          maxMemory > 0 ? Math.round((usedMemory / maxMemory) * 100) : 0,
        fragmentation: memoryStats.mem_fragmentation_ratio || 'unknown',
        rss: this.formatBytes(parseInt(memoryStats.used_memory_rss || '0')),
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Memory check not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Vérifie les performances Redis
   */
  async checkRedisPerformance(key: string): Promise<HealthIndicatorResult> {
    if (!this.redis || !Redis) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Redis performance check skipped - Redis not configured',
      });
    }

    try {
      const start = Date.now();

      // Test de performance avec SET/GET
      const testKey = `health_check_${start}`;
      const testValue = 'performance_test';

      await this.redis.set(testKey, testValue, 'EX', 10); // Expire dans 10 secondes
      const retrievedValue = await this.redis.get(testKey);
      await this.redis.del(testKey);

      const responseTime = Date.now() - start;
      const isHealthy = responseTime < 50 && retrievedValue === testValue;

      return this.createStatus(key, isHealthy, {
        responseTime: `${responseTime}ms`,
        operationsPerSecond: Math.round(1000 / responseTime),
        dataIntegrity: retrievedValue === testValue,
        threshold: '50ms',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new HealthCheckError(
        'Redis performance check failed',
        this.createStatus(key, false, { error: errorMessage }),
      );
    }
  }

  /**
   * Parse les informations Redis
   */
  private parseRedisInfo(info: string): Record<string, string> {
    const result: Record<string, string> = {};
    const lines = info.split('\r\n');

    for (const line of lines) {
      if (line.includes(':')) {
        const [key, value] = line.split(':');
        if (key && value !== undefined) {
          result[key] = value;
        }
      }
    }

    return result;
  }

  /**
   * Formate les bytes en format lisible
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';

    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  }
}
