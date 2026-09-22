import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { FeatureFlagService } from '../../common/services/feature-flag.service';

export interface AnalyticsDatabaseConfig {
  url?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
  ssl: boolean;
}

/**
 * 🔌 Palier 4 : réplica analytique en lecture seule.
 *
 * Objectif : sortir les requêtes analytiques de la connexion OLTP et activer la
 * défense en profondeur RLS (rôle applicatif restreint).
 *
 * Règles strictes :
 * - **jamais d'écriture** : ce datasource ne sert qu'aux `SELECT` du moteur ;
 *   les rollups continuent d'écrire sur la connexion principale ;
 * - **désactivé par défaut** (`FEATURE_ANALYTICS_READ_REPLICA_ENABLED`) ;
 * - **jamais bloquant** : si la configuration est absente ou la connexion
 *   impossible, on retombe silencieusement sur la connexion principale (avec log) ;
 * - chaque requête est exécutée dans une transaction qui positionne
 *   `app.current_tenant_id`, de sorte que les policies RLS s'appliquent.
 */
@Injectable()
export class AnalyticsDataSourceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsDataSourceService.name);
  private replica?: DataSource;
  private available = false;
  private initialisationAttempted = false;

  constructor(
    private readonly primary: DataSource,
    private readonly configService: ConfigService,
    private readonly featureFlags: FeatureFlagService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.isEnabled()) {
      return;
    }
    await this.ensureReplica();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.replica?.isInitialized) {
      try {
        await this.replica.destroy();
      } catch (error) {
        this.logger.warn(
          `Fermeture du réplica analytique ignorée : ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  isEnabled(): boolean {
    return this.featureFlags?.isEnabled('ANALYTICS_READ_REPLICA_ENABLED') ?? false;
  }

  /** Le réplica n'est utilisé que s'il est activé ET réellement connecté. */
  isAvailable(): boolean {
    return this.isEnabled() && this.available && this.replica?.isInitialized === true;
  }

  readConfig(): AnalyticsDatabaseConfig | null {
    const url =
      this.configService?.get<string>('ANALYTICS_DB_URL') ||
      process.env.ANALYTICS_DB_URL;
    const host =
      this.configService?.get<string>('ANALYTICS_DB_HOST') ||
      process.env.ANALYTICS_DB_HOST;

    if (!url && !host) {
      return null;
    }

    const sslRaw =
      this.configService?.get<string>('ANALYTICS_DB_SSL') ||
      process.env.ANALYTICS_DB_SSL;

    return {
      url,
      host,
      port: Number(
        this.configService?.get<string>('ANALYTICS_DB_PORT') ||
          process.env.ANALYTICS_DB_PORT ||
          5432,
      ),
      username:
        this.configService?.get<string>('ANALYTICS_DB_USER') ||
        process.env.ANALYTICS_DB_USER,
      password:
        this.configService?.get<string>('ANALYTICS_DB_PASSWORD') ||
        process.env.ANALYTICS_DB_PASSWORD,
      database:
        this.configService?.get<string>('ANALYTICS_DB_NAME') ||
        process.env.ANALYTICS_DB_NAME,
      ssl: ['1', 'true', 'yes', 'on', 'require'].includes(
        (sslRaw ?? '').toLowerCase(),
      ),
    };
  }

  private async ensureReplica(): Promise<boolean> {
    if (!this.isEnabled()) {
      return false;
    }
    if (this.available) {
      return true;
    }
    if (this.initialisationAttempted && !this.available) {
      return false;
    }
    this.initialisationAttempted = true;

    const config = this.readConfig();
    if (!config) {
      this.logger.warn(
        'Réplica analytique activé mais aucune configuration ANALYTICS_DB_* fournie : connexion OLTP conservée.',
      );
      return false;
    }

    try {
      this.replica = new DataSource({
        type: 'postgres',
        ...(config.url
          ? { url: config.url }
          : {
              host: config.host,
              port: config.port,
              username: config.username,
              password: config.password,
              database: config.database,
            }),
        ssl: (config.ssl
          ? {
              rejectUnauthorized:
                process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
            }
          : false) as any,
        entities: [],
        synchronize: false,
        migrationsRun: false,
        logging: false,
        extra: { max: 5 },
      });
      await this.replica.initialize();
      this.available = true;
      this.logger.log(
        'Réplica analytique en lecture seule connecté (RLS appliquée par requête).',
      );
      return true;
    } catch (error) {
      this.available = false;
      this.logger.error(
        `Connexion au réplica analytique impossible, repli sur l'OLTP : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  /**
   * Exécute une requête analytique.
   * - réplica disponible → transaction + `SET LOCAL app.current_tenant_id` (RLS) ;
   * - sinon → connexion principale, comportement inchangé.
   */
  async runQuery<T = unknown>(
    tenantId: number,
    sql: string,
    params: unknown[] = [],
  ): Promise<T> {
    // Le réplica n'est sollicité que s'il est EXPLICITEMENT activé : sans ce
    // garde-fou, la simple présence d'ANALYTICS_DB_* ouvrait un second pool de
    // connexions alors que le flag était désactivé (saturation des connexions).
    if (!this.isEnabled()) {
      return this.primary.query(sql, params) as Promise<T>;
    }

    const useReplica = await this.ensureReplica().catch(() => false);
    if (!useReplica || !this.replica) {
      return this.primary.query(sql, params) as Promise<T>;
    }

    if (!Number.isInteger(tenantId) || tenantId <= 0) {
      // Aucun contexte tenant valide : on ne touche pas au réplica.
      return this.primary.query(sql, params) as Promise<T>;
    }

    return this.replica.transaction(async (manager) => {
      await manager.query(`SET LOCAL app.current_tenant_id = '${tenantId}'`);
      return manager.query(sql, params);
    }) as Promise<T>;
  }
}
