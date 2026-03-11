import { Injectable, Inject, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { createHash } from 'crypto';

export interface CacheOptions {
  ttl?: number; // Time to live en secondes
  prefix?: string;
  version?: number;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private readonly defaultTTL = 600; // 10 minutes

  constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) {}

  /**
   * Génère une clé de cache unique basée sur les paramètres
   */
  generateKey(prefix: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .reduce(
        (acc, key) => {
          if (params[key] !== undefined && params[key] !== null) {
            acc[key] = params[key];
          }
          return acc;
        },
        {} as Record<string, any>,
      );

    const paramString = JSON.stringify(sortedParams);
    const hash = createHash('md5').update(paramString).digest('hex');
    return `${prefix}:${hash}`;
  }

  /**
   * Récupère une valeur du cache ou exécute la fonction si non présente
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    options?: CacheOptions,
  ): Promise<T> {
    try {
      // Essayer de récupérer depuis le cache
      const cached = await this.cacheManager.get<T>(key);
      if (cached !== undefined && cached !== null) {
        this.logger.debug(`Cache hit for key: ${key}`);
        return cached;
      }

      // Si pas en cache, exécuter la factory
      this.logger.debug(`Cache miss for key: ${key}`);
      const result = await factory();

      // Mettre en cache le résultat
      const ttl = options?.ttl || this.defaultTTL;
      await this.cacheManager.set(key, result, ttl * 1000);

      return result;
    } catch (error) {
      this.logger.error(`Cache error for key ${key}:`, error);
      // En cas d'erreur de cache, continuer sans cache
      return factory();
    }
  }

  /**
   * Invalide une clé de cache
   */
  async invalidate(key: string): Promise<void> {
    try {
      await this.cacheManager.del(key);
      this.logger.debug(`Invalidated cache key: ${key}`);
    } catch (error) {
      this.logger.error(`Error invalidating cache key ${key}:`, error);
    }
  }

  /**
   * Invalide toutes les clés correspondant à un pattern
   */
  async invalidatePattern(pattern: string): Promise<void> {
    try {
      // Note: Ceci nécessite une implémentation Redis spécifique
      // Avec les nouvelles versions de cache-manager, nous utilisons stores au lieu de store
      const store = this.cacheManager.stores?.[0] as any;
      if (store && typeof store.keys === 'function') {
        const keys = await store.keys(`${pattern}*`);
        if (keys && keys.length > 0) {
          await Promise.all(
            keys.map((key: string) => this.cacheManager.del(key)),
          );
          this.logger.debug(
            `Invalidated ${keys.length} cache keys matching pattern: ${pattern}`,
          );
        }
      } else {
        this.logger.warn(
          `Pattern invalidation not supported with current cache store implementation`,
        );
      }
    } catch (error) {
      this.logger.error(`Error invalidating cache pattern ${pattern}:`, error);
    }
  }

  /**
   * Décorateur pour mettre en cache automatiquement les résultats d'une méthode
   */
  static Cacheable(options?: CacheOptions & { keyPrefix?: string }) {
    return function (
      target: any,
      propertyName: string,
      descriptor: PropertyDescriptor,
    ) {
      const originalMethod = descriptor.value;

      descriptor.value = async function (...args: any[]) {
        const cacheService = (this as any).cacheService;
        if (!cacheService || !(cacheService instanceof CacheService)) {
          // Si pas de service de cache, exécuter normalement
          return originalMethod.apply(this, args);
        }

        // Générer la clé de cache
        const prefix =
          options?.keyPrefix || `${target.constructor.name}:${propertyName}`;
        const key = cacheService.generateKey(prefix, { args });

        // Utiliser getOrSet pour gérer le cache
        return cacheService.getOrSet(
          key,
          () => originalMethod.apply(this, args),
          options,
        );
      };

      return descriptor;
    };
  }

  /**
   * Décorateur pour invalider le cache après l'exécution d'une méthode
   */
  static CacheEvict(patterns: string[]) {
    return function (
      target: any,
      propertyName: string,
      descriptor: PropertyDescriptor,
    ) {
      const originalMethod = descriptor.value;

      descriptor.value = async function (...args: any[]) {
        const result = await originalMethod.apply(this, args);

        const cacheService = (this as any).cacheService;
        if (cacheService && cacheService instanceof CacheService) {
          // Invalider tous les patterns après l'exécution
          await Promise.all(
            patterns.map((pattern) => cacheService.invalidatePattern(pattern)),
          );
        }

        return result;
      };

      return descriptor;
    };
  }

  /**
   * Récupère les statistiques du cache
   */
  async getStats(): Promise<{
    size: number;
    hits: number;
    misses: number;
    hitRate: number;
  }> {
    // Cette implémentation dépend du store Redis utilisé
    // Exemple simplifié
    return {
      size: 0,
      hits: 0,
      misses: 0,
      hitRate: 0,
    };
  }
}
