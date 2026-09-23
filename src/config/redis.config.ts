import { registerAs } from '@nestjs/config';
import { Logger } from '@nestjs/common';

export interface NormalizedRedisConfig {
  /** Redis usable (REDIS_ENABLED=true + une cible explicite non-localhost). */
  enabled: boolean;
  /** URL brute si fournie (REDIS_URL), sinon undefined. */
  url?: string;
  host: string;
  port: number;
  password?: string;
  db: number;
  /** Options ioredis pour TLS (rediss:, Upstash, port 6380 ou REDIS_TLS=true). */
  tls?: { rejectUnauthorized: boolean };
  /** Préfixe applicatif des clés (utilisé par le cache partagé et le store Keyv). */
  keyPrefix: string;
  ttl: number;
  max: number;
}

/**
 * Source de vérité UNIQUE pour Redis.
 *
 * Supporte REDIS_URL (Upstash, Railway, ElastiCache…) ou les variables
 * individuelles REDIS_HOST/REDIS_PORT/REDIS_PASSWORD/REDIS_DB.
 *
 * `enabled` est vrai uniquement si REDIS_ENABLED=true ET qu'une cible
 * explicite existe (URL, ou host défini et différent de localhost). Cela évite
 * toute dépendance implicite à localhost : sans configuration explicite, Redis
 * reste désactivé et les consommateurs retombent proprement sur leur fallback.
 *
 * Ce même objet alimente :
 *  - le CacheModule global (cache-manager, via un store Keyv),
 *  - RedisCacheService (client ioredis partagé),
 *  - Bull (queues).
 */
export default registerAs('redis', (): NormalizedRedisConfig => {
  const rawEnabled = process.env.REDIS_ENABLED === 'true';
  const redisUrl = process.env.REDIS_URL?.trim() || undefined;
  const explicitHost = process.env.REDIS_HOST?.trim() || undefined;
  const ttl = parseInt(process.env.REDIS_TTL || '600', 10);
  const max = parseInt(process.env.REDIS_MAX || '100', 10);
  const keyPrefix =
    process.env.REDIS_KEY_PREFIX?.trim() || 'mediqora:cache:';

  if (redisUrl) {
    try {
      const url = new URL(redisUrl);
      const host = url.hostname;
      const port = parseInt(url.port || '6379', 10);
      const useTls =
        url.protocol === 'rediss:' ||
        port === 6380 ||
        host.includes('upstash.io') ||
        process.env.REDIS_TLS === 'true';

      return {
        enabled: rawEnabled,
        url: redisUrl,
        host,
        port,
        password: url.password || process.env.REDIS_PASSWORD || undefined,
        db: parseInt(url.pathname.slice(1) || '0', 10),
        tls: useTls
          ? {
              rejectUnauthorized:
                process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false',
            }
          : undefined,
        keyPrefix,
        ttl,
        max,
      };
    } catch {
      // URL invalide : on retombe sur les variables individuelles ci-dessous.
      Logger.warn('⚠️ REDIS_URL invalide, utilisation des variables REDIS_*');
    }
  }

  const host = explicitHost || 'localhost';
  const port = parseInt(process.env.REDIS_PORT || '6379', 10);
  const useTls =
    port === 6380 ||
    host.includes('upstash.io') ||
    process.env.REDIS_TLS === 'true';
  const targetDefined = !!explicitHost && explicitHost !== 'localhost';

  return {
    enabled: rawEnabled && targetDefined,
    url: undefined,
    host,
    port,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
    tls: useTls
      ? {
          rejectUnauthorized:
            process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false',
        }
      : undefined,
    keyPrefix,
    ttl,
    max,
  };
});
