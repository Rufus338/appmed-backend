import { Injectable, Logger } from '@nestjs/common';
import {
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class DatabaseHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(DatabaseHealthIndicator.name);

  constructor(@InjectDataSource() private dataSource: DataSource) {
    super();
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
   * Vérifie les performances de la base de données
   */
  async checkDatabasePerformance(key: string): Promise<HealthIndicatorResult> {
    const start = Date.now();

    try {
      // Test de requête simple
      await this.dataSource.query('SELECT 1');
      const responseTime = Date.now() - start;

      const isHealthy = responseTime < 100; // Moins de 100ms

      const result = this.createStatus(key, isHealthy, {
        responseTime: `${responseTime}ms`,
        status: isHealthy ? 'optimal' : 'slow',
        threshold: '100ms',
      });

      if (!isHealthy) {
        this.logger.warn(`Database response time is slow: ${responseTime}ms`);
      }

      return result;
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new HealthCheckError(
        'Database performance check failed',
        this.createStatus(key, false, {
          error: errorMessage,
        }),
      );
    }
  }

  /**
   * Vérifie le nombre de connexions à la base de données
   */
  async checkDatabaseConnections(key: string): Promise<HealthIndicatorResult> {
    try {
      // Pour PostgreSQL
      const result = await this.dataSource.query(`
        SELECT 
          count(*) as total,
          count(*) FILTER (WHERE state = 'active') as active,
          count(*) FILTER (WHERE state = 'idle') as idle,
          count(*) FILTER (WHERE state = 'idle in transaction') as idle_in_transaction
        FROM pg_stat_activity
        WHERE datname = current_database()
      `);

      const connections = result[0];
      const maxConnections = 100; // À configurer selon votre setup

      const isHealthy = connections.total < maxConnections * 0.8;

      return this.createStatus(key, isHealthy, {
        current: parseInt(connections.total),
        active: parseInt(connections.active),
        idle: parseInt(connections.idle),
        idleInTransaction: parseInt(connections.idle_in_transaction),
        max: maxConnections,
        usage: `${Math.round((connections.total / maxConnections) * 100)}%`,
      });
    } catch (error: unknown) {
      // Si ce n'est pas PostgreSQL ou en cas d'erreur
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Connection check not available for this database',
        error: errorMessage,
      });
    }
  }

  /**
   * Vérifie la taille de la base de données
   */
  async checkDatabaseSize(key: string): Promise<HealthIndicatorResult> {
    try {
      // Pour PostgreSQL
      const result = await this.dataSource.query(`
        SELECT 
          pg_database_size(current_database()) as size,
          pg_size_pretty(pg_database_size(current_database())) as size_pretty
      `);

      const dbSize = parseInt(result[0].size);
      const maxSize = 10 * 1024 * 1024 * 1024; // 10GB

      const isHealthy = dbSize < maxSize * 0.8;

      return this.createStatus(key, isHealthy, {
        current: result[0].size_pretty,
        currentBytes: dbSize,
        maxBytes: maxSize,
        usage: `${Math.round((dbSize / maxSize) * 100)}%`,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Size check not available for this database',
        error: errorMessage,
      });
    }
  }

  /**
   * Vérifie les tables les plus volumineuses
   */
  async checkLargeTables(key: string): Promise<HealthIndicatorResult> {
    try {
      const result = await this.dataSource.query(`
        SELECT 
          schemaname,
          tablename,
          pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size,
          pg_total_relation_size(schemaname||'.'||tablename) as size_bytes
        FROM pg_tables
        WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
        LIMIT 5
      `);

      const largeTables = result.map((row: any) => ({
        table: `${row.schemaname}.${row.tablename}`,
        size: row.size,
        sizeBytes: parseInt(row.size_bytes),
      }));

      return this.createStatus(key, true, {
        largeTables,
        recommendation:
          largeTables[0]?.sizeBytes > 1024 * 1024 * 1024
            ? 'Consider archiving old data'
            : 'Table sizes are optimal',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Table size check not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Vérifie les requêtes lentes
   */
  async checkSlowQueries(key: string): Promise<HealthIndicatorResult> {
    try {
      const result = await this.dataSource.query(`
        SELECT 
          query,
          calls,
          total_time,
          mean_time,
          max_time
        FROM pg_stat_statements
        WHERE mean_time > 100
        ORDER BY mean_time DESC
        LIMIT 5
      `);

      const hasSlowQueries = result.length > 0;

      return this.createStatus(key, !hasSlowQueries, {
        slowQueriesCount: result.length,
        queries: result.map((q: any) => ({
          query: q.query.substring(0, 100) + '...',
          calls: parseInt(q.calls),
          avgTime: `${Math.round(q.mean_time)}ms`,
          maxTime: `${Math.round(q.max_time)}ms`,
        })),
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Slow query check requires pg_stat_statements extension',
        error: errorMessage,
      });
    }
  }
}
