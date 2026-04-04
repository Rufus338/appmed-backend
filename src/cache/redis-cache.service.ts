import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface CacheOptions {
  ttl?: number;
  prefix?: string;
  serialize?: boolean;
}

@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redis: Redis | null = null;
  private readonly enabled: boolean = false;
  private readonly defaultTTL = 300; // 5 minutes
  private readonly defaultPrefix = 'appmed:';
  private lastErrorLogTime = 0; // ✅ Pour éviter le spam de logs

  constructor(private readonly configService: ConfigService) {
    // ✅ DÉSACTIVATION COMPLÈTE DE REDIS - Utilisation uniquement de la base de données locale
    // Pour réactiver Redis, définir REDIS_ENABLED=true dans les variables d'environnement
    const redisEnabled = this.configService.get<string>('REDIS_ENABLED') === 'true';
    
    if (!redisEnabled) {
      this.logger.log('ℹ️ Redis désactivé - Utilisation de la base de données locale uniquement');
      this.enabled = false;
      // @ts-ignore - keep property defined but null when disabled
      this.redis = null as any;
      return;
    }

    // Utiliser la configuration Redis centralisée (supporte REDIS_URL)
    const redisConfig = this.configService.get('redis');
    const redisHost = redisConfig?.host || this.configService.get<string>('REDIS_HOST');
    
    if (!redisHost || redisHost === 'localhost') {
      this.logger.warn('⚠️ REDIS_HOST non défini ou localhost - Redis désactivé pour ce service');
      this.enabled = false;
      // @ts-ignore - keep property defined but null when disabled
      this.redis = null as any;
      return;
    }

    this.enabled = true;

    // ✅ FIX: Prioriser REDIS_URL (plus stable sur Railway)
    const redisUrl = this.configService.get<string>('REDIS_URL');
    const redisPort = redisConfig?.port || this.configService.get<number>('REDIS_PORT', 6379);
    
    let ioredisConfig: any = {
      maxRetriesPerRequest: 1, // ✅ FAIL FAST: ne pas accumuler les tentatives
      lazyConnect: true,
      keepAlive: 10000,
      connectTimeout: 3000, // ✅ FAIL FAST
      commandTimeout: 3000, // ✅ FAIL FAST
      family: 4,
      retryStrategy: (times: number) => {
        if (times > 3) return null; // Arrêter après 3 tentatives d'auto-retry
        return Math.min(times * 100, 2000);
      }
    };

    if (redisUrl) {
      this.logger.log('ℹ️ Connexion Redis via REDIS_URL...');
      this.redis = new Redis(redisUrl, ioredisConfig);
    } else {
      this.logger.log(`ℹ️ Connexion Redis via HOST=${redisHost}:${redisPort}...`);
      ioredisConfig = {
        ...ioredisConfig,
        host: redisHost,
        port: redisPort,
        db: redisConfig?.db || this.configService.get<number>('REDIS_DB', 0),
      };

      if (redisConfig?.password || this.configService.get<string>('REDIS_PASSWORD')) {
        ioredisConfig.password = redisConfig?.password || this.configService.get<string>('REDIS_PASSWORD');
      }
      
      // Activer TLS si le port est 6380 (port TLS standard pour Upstash)
      if (redisPort === 6380 || redisHost.includes('upstash.io')) {
        ioredisConfig.tls = { rejectUnauthorized: false };
      }
      
      this.redis = new Redis(ioredisConfig);
    }

    this.redis.on('connect', () => {
      this.logger.log('✅ Redis connecté');
    });

    this.redis.on('error', (error) => {
      const now = Date.now();
      if (now - this.lastErrorLogTime > 5 * 60 * 1000) {
        this.logger.error('❌ Redis Error (Fail-over enabled):', error.message);
        this.lastErrorLogTime = now;
      }
    });

    this.redis.on('ready', () => {
      this.logger.log('🚀 Redis prêt');
    });
  }

  private getRedisClient(): Redis {
    if (!this.redis) {
      throw new Error('Redis client non initialisé');
    }
    return this.redis;
  }

  /**
   * Définit une valeur en cache avec options
   */
  async set(
    key: string,
    value: any,
    options: CacheOptions = {},
  ): Promise<void> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping set for key=${key}`);
      return;
    }
    try {
      const { ttl = this.defaultTTL, prefix = this.defaultPrefix, serialize = true } = options;
      const fullKey = `${prefix}${key}`;
      const dataToStore = serialize ? JSON.stringify(value) : value;

      await this.getRedisClient().setex(fullKey, ttl, dataToStore);
      this.logger.debug(`Cache SET: ${fullKey} (TTL: ${ttl}s)`);
    } catch (error) {
      // ✅ Throttling des warnings
      const now = Date.now();
      if (this.enabled && (now - this.lastErrorLogTime > 15 * 60 * 1000)) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.warn(`⚠️ Redis indisponible pour SET cache: ${key} - ${errorMessage}`);
        this.lastErrorLogTime = now;
      }
      // Ne pas throw pour permettre à l'application de continuer
    }
  }

  /**
   * Récupère une valeur du cache
   */
  async get<T = any>(
    key: string,
    options: CacheOptions = {},
  ): Promise<T | null> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping get for key=${key}`);
      return null;
    }
    try {
      const { prefix = this.defaultPrefix, serialize = true } = options;
      const fullKey = `${prefix}${key}`;

      const value = await this.getRedisClient().get(fullKey);
      
      if (value === null) {
        this.logger.debug(`Cache MISS: ${fullKey}`);
        return null;
      }

      this.logger.debug(`Cache HIT: ${fullKey}`);
      return serialize ? JSON.parse(value) : (value as T);
    } catch (error) {
       // ✅ Throttling des warnings
      const now = Date.now();
      if (this.enabled && (now - this.lastErrorLogTime > 15 * 60 * 1000)) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.warn(`⚠️ Redis indisponible pour GET cache: ${key} - ${errorMessage}`);
        this.lastErrorLogTime = now;
      }
      return null;
    }
  }

  /**
   * Supprime une clé du cache
   */
  async del(key: string, options: CacheOptions = {}): Promise<void> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping del for key=${key}`);
      return;
    }
    try {
      const { prefix = this.defaultPrefix } = options;
      const fullKey = `${prefix}${key}`;

      await this.getRedisClient().del(fullKey);
      this.logger.debug(`Cache DEL: ${fullKey}`);
    } catch (error) {
      this.logger.error(`Erreur lors du DEL cache: ${key}`, error);
      throw error;
    }
  }

  /**
   * Supprime plusieurs clés avec un pattern
   */
  async delPattern(pattern: string, options: CacheOptions = {}): Promise<void> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping delPattern for pattern=${pattern}`);
      return;
    }
    try {
      const { prefix = this.defaultPrefix } = options;
      const fullPattern = `${prefix}${pattern}`;

      const keys = await this.getRedisClient().keys(fullPattern);
      if (keys.length > 0) {
        await this.getRedisClient().del(...keys);
        this.logger.debug(`Cache DEL PATTERN: ${fullPattern} (${keys.length} clés supprimées)`);
      }
    } catch (error) {
      // ✅ Ne pas bloquer l'application si Redis est indisponible
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.warn(`⚠️ Redis indisponible pour DEL PATTERN cache: ${pattern} - ${errorMessage}`);
      // Ne pas throw pour permettre à l'application de continuer
    }
  }

  /**
   * Vérifie si une clé existe
   */
  async exists(key: string, options: CacheOptions = {}): Promise<boolean> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping exists for key=${key}`);
      return false;
    }
    try {
      const { prefix = this.defaultPrefix } = options;
      const fullKey = `${prefix}${key}`;

      const exists = await this.getRedisClient().exists(fullKey);
      return exists === 1;
    } catch (error) {
      // ✅ Ne pas bloquer l'application si Redis est indisponible
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.warn(`⚠️ Redis indisponible pour EXISTS cache: ${key} - ${errorMessage}`);
      return false; // Fail-open : considérer comme non existant
    }
  }

  /**
   * Incrémente une valeur numérique
   */
  async incr(key: string, options: CacheOptions = {}): Promise<number> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping incr for key=${key}`);
      return 0;
    }
    try {
      const { prefix = this.defaultPrefix, ttl = this.defaultTTL } = options;
      const fullKey = `${prefix}${key}`;

      const value = await this.getRedisClient().incr(fullKey);
      await this.getRedisClient().expire(fullKey, ttl);
      
      this.logger.debug(`Cache INCR: ${fullKey} = ${value}`);
      return value;
    } catch (error) {
      // ✅ Ne pas bloquer l'application si Redis est indisponible
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.warn(`⚠️ Redis indisponible pour INCR cache: ${key} - ${errorMessage}`);
      return 0; // Retourner 0 en cas d'erreur
    }
  }

  /**
   * Définit une valeur avec TTL conditionnel
   */
  async setIfNotExists(
    key: string,
    value: any,
    options: CacheOptions = {},
  ): Promise<boolean> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - skipping setIfNotExists for key=${key}`);
      return false;
    }
    try {
      const { ttl = this.defaultTTL, prefix = this.defaultPrefix, serialize = true } = options;
      const fullKey = `${prefix}${key}`;
      const dataToStore = serialize ? JSON.stringify(value) : value;

      const result = await this.getRedisClient().set(fullKey, dataToStore, 'EX', ttl, 'NX');
      const success = result === 'OK';
      
      this.logger.debug(`Cache SET NX: ${fullKey} (${success ? 'SUCCESS' : 'EXISTS'})`);
      return success;
    } catch (error) {
      this.logger.error(`Erreur lors du SET NX cache: ${key}`, error);
      return false;
    }
  }

  /**
   * Cache intelligent pour les requêtes de base de données
   */
  async getCachedQuery<T>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    options: CacheOptions = {},
  ): Promise<T> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - executing query without cache: ${cacheKey}`);
      return await queryFn();
    }

    // Essayer de récupérer du cache d'abord
    const cached = await this.get<T>(cacheKey, options);
    if (cached !== null) {
      this.logger.debug(`Cache HIT pour requête: ${cacheKey}`);
      return cached;
    }

    this.logger.debug(`Cache MISS pour requête: ${cacheKey}`);
    
    // Exécuter la requête si pas en cache
    const result = await queryFn();
    
    // Mettre en cache le résultat
    await this.set(cacheKey, result, options);
    
    return result;
  }

  /**
   * Cache avec invalidation automatique
   */
  async getCachedWithInvalidation<T>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    invalidationPattern: string,
    options: CacheOptions = {},
  ): Promise<T> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - executing query without invalidation: ${cacheKey}`);
      return await queryFn();
    }

    const result = await this.getCachedQuery(cacheKey, queryFn, options);

    // Invalider les caches liés
    await this.delPattern(invalidationPattern, options);
    this.logger.debug(`Cache invalidé pour pattern: ${invalidationPattern}`);

    return result;
  }

  /**
   * Cache avec retry automatique
   */
  async getCachedWithRetry<T>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    options: CacheOptions = {},
    maxRetries: number = 3,
  ): Promise<T> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - executing query without retry: ${cacheKey}`);
      return await queryFn();
    }

    let lastError: Error;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await this.getCachedQuery(cacheKey, queryFn, options);
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(`Tentative ${attempt}/${maxRetries} échouée pour ${cacheKey}:`, error);

        if (attempt < maxRetries) {
          // Attendre avant de réessayer (backoff exponentiel)
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        }
      }
    }

    throw lastError!;
  }

  /**
   * Cache avec métriques de performance
   */
  async getCachedWithMetrics<T>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    options: CacheOptions = {},
  ): Promise<T> {
    if (!this.enabled) {
      this.logger.debug(`Redis disabled - executing query without metrics: ${cacheKey}`);
      return await queryFn();
    }

    const startTime = Date.now();

    try {
      const result = await this.getCachedQuery(cacheKey, queryFn, options);
      const duration = Date.now() - startTime;

      this.logger.debug(`Cache query exécutée en ${duration}ms: ${cacheKey}`);

      // Ici on pourrait envoyer des métriques à Prometheus
      // this.metricsService.recordCacheQueryDuration(cacheKey, duration);

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Cache query échouée en ${duration}ms: ${cacheKey}`, error);
      throw error;
    }
  }

  /**
   * Cache pour les statistiques avec TTL long
   */
  async getCachedStats<T>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    ttl: number = 3600, // 1 heure par défaut
  ): Promise<T> {
    return this.getCachedQuery(cacheKey, queryFn, { ttl });
  }

  /**
   * Cache pour les données utilisateur avec TTL court
   */
  async getCachedUserData<T>(
    userId: number,
    dataType: string,
    queryFn: () => Promise<T>,
    ttl: number = 300, // 5 minutes par défaut
  ): Promise<T> {
    const cacheKey = `user:${userId}:${dataType}`;
    return this.getCachedQuery(cacheKey, queryFn, { ttl });
  }

  /**
   * Cache pour les données patient avec invalidation
   */
  async getCachedPatientData<T>(
    patientId: number,
    dataType: string,
    queryFn: () => Promise<T>,
    ttl: number = 600, // 10 minutes par défaut
  ): Promise<T> {
    const cacheKey = `patient:${patientId}:${dataType}`;
    const invalidationPattern = `patient:${patientId}:*`;
    
    return this.getCachedWithInvalidation(cacheKey, queryFn, invalidationPattern, { ttl });
  }

  /**
   * Cache pour les listes avec pagination
   */
  async getCachedList<T>(
    entity: string,
    filters: Record<string, any>,
    page: number,
    limit: number,
    queryFn: () => Promise<T>,
    ttl: number = 300, // 5 minutes par défaut
  ): Promise<T> {
    const filterString = Object.entries(filters)
      .map(([key, value]) => `${key}:${value}`)
      .join(':');
    const cacheKey = `list:${entity}:${filterString}:${page}:${limit}`;
    
    return this.getCachedQuery(cacheKey, queryFn, { ttl });
  }

  /**
   * Invalide tous les caches liés à une entité
   */
  async invalidateEntityCache(entity: string, entityId?: number): Promise<void> {
    const pattern = entityId ? `${entity}:${entityId}:*` : `${entity}:*`;
    await this.delPattern(pattern);
    this.logger.debug(`Cache invalidé pour: ${pattern}`);
  }

  /**
   * Obtient les statistiques du cache
   */
  async getCacheStats(): Promise<{
    totalKeys: number;
    memoryUsage: string;
    hitRate: number;
  }> {
    if (!this.enabled) {
      this.logger.debug('Redis disabled - returning empty cache stats');
      return { totalKeys: 0, memoryUsage: '0B', hitRate: 0 };
    }

    try {
      const info = await this.getRedisClient().info('stats');
      const keyspace = await this.getRedisClient().info('keyspace');

      // Parser les informations Redis
      const stats = this.parseRedisInfo(info);
      const keyspaceInfo = this.parseRedisKeyspace(keyspace);

      return {
        totalKeys: keyspaceInfo.totalKeys || 0,
        memoryUsage: stats.usedMemoryHuman || '0B',
        hitRate: stats.keyspaceHits / (stats.keyspaceHits + stats.keyspaceMisses) || 0,
      };
    } catch (error) {
      this.logger.error('Erreur lors de la récupération des stats Redis:', error);
      return { totalKeys: 0, memoryUsage: '0B', hitRate: 0 };
    }
  }

  /**
   * Parse les informations Redis
   */
  private parseRedisInfo(info: string): Record<string, any> {
    const lines = info.split('\r\n');
    const stats: Record<string, any> = {};
    
    lines.forEach(line => {
      const [key, value] = line.split(':');
      if (key && value) {
        stats[key] = isNaN(Number(value)) ? value : Number(value);
      }
    });
    
    return stats;
  }

  /**
   * Parse les informations keyspace Redis
   */
  private parseRedisKeyspace(keyspace: string): Record<string, any> {
    const lines = keyspace.split('\r\n');
    const stats: Record<string, any> = {};
    let totalKeys = 0;
    
    lines.forEach(line => {
      if (line.startsWith('db')) {
        const match = line.match(/keys=(\d+)/);
        if (match && match[1]) {
          totalKeys += parseInt(match[1], 10);
        }
      }
    });
    
    stats.totalKeys = totalKeys;
    return stats;
  }

  /**
   * Nettoie les ressources à la fermeture
   */
  async onModuleDestroy(): Promise<void> {
    if (!this.enabled || !this.redis) return;

    if (this.redis.status === 'end' || this.redis.status === 'close') {
      this.logger.log('Redis already closed');
      return;
    }
    try {
      await this.redis.quit();
      this.logger.log('Redis déconnecté');
    } catch (error) {
      // Ignorer les erreurs de déconnexion si Redis est désactivé
      this.logger.warn('Erreur lors de la déconnexion Redis:', (error as Error).message);
    }
  }
}
