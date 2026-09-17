import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

/**
 * 🗄️ Cache analytique tenanté (MVP en mémoire, remplaçable par Redis).
 *
 * Règle absolue : la clé contient TOUJOURS le tenant.
 * `analytics:v1:tenant:{tenantId}:spec:{sha256(spec)}:ver:{version}`.
 * Une clé sans tenant est impossible par construction.
 */
@Injectable()
export class AnalyticsCacheService {
  private readonly logger = new Logger(AnalyticsCacheService.name);
  private readonly store = new Map<string, CacheEntry>();

  /** Incrémenter pour invalider tout le cache analytique. */
  private static readonly CACHE_VERSION = '1';

  /** TTL : détail court, agrégats un peu plus longs. */
  private static readonly TTL_DETAIL_MS = 60_000;
  private static readonly TTL_AGGREGATE_MS = 300_000;

  /** Nombre maximum d'entrées (garde-fou mémoire). */
  private static readonly MAX_ENTRIES = 5_000;

  buildKey(tenantId: number, spec: unknown, detail = false): string {
    const hash = createHash('sha256')
      .update(JSON.stringify(spec ?? {}))
      .digest('hex')
      .slice(0, 32);
    const kind = detail ? 'detail' : 'agg';
    return `analytics:v${AnalyticsCacheService.CACHE_VERSION}:tenant:${tenantId}:${kind}:spec:${hash}`;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set(key: string, value: unknown, detail = false): void {
    if (this.store.size >= AnalyticsCacheService.MAX_ENTRIES) {
      this.evictOldest();
    }
    this.store.set(key, {
      value,
      expiresAt:
        Date.now() +
        (detail
          ? AnalyticsCacheService.TTL_DETAIL_MS
          : AnalyticsCacheService.TTL_AGGREGATE_MS),
    });
  }

  /** Invalidation ciblée par événement métier (consultation, sortie, examen...). */
  invalidateTenant(tenantId: number): number {
    const prefix = `analytics:v${AnalyticsCacheService.CACHE_VERSION}:tenant:${tenantId}:`;
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  /** Utile en test : vérifier qu'aucune clé ne mélange deux tenants. */
  keys(): string[] {
    return Array.from(this.store.keys());
  }

  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldest = Number.POSITIVE_INFINITY;
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt < oldest) {
        oldest = entry.expiresAt;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.store.delete(oldestKey);
      this.logger.debug(`Cache analytique : éviction de ${oldestKey}`);
    }
  }
}
