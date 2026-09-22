import type { Redis } from 'ioredis';

/**
 * Adaptateur de store Keyv adossé à Redis (ioredis partagé).
 *
 * Utilisé pour alimenter le `CacheModule` global de NestJS (cache-manager v6,
 * basé sur Keyv) avec le MÊME Redis que `RedisCacheService` et Bull.
 *
 * Contrat : Keyv sérialise lui-même la valeur (`{ value, expires }`) et passe la
 * chaîne au store. On stocke donc la chaîne telle quelle, avec un TTL Redis
 * natif (PX, en millisecondes) pour ne pas conserver d'entrées expirées.
 *
 * Aucune connexion n'est créée ni fermée ici : le client ioredis est partagé et
 * possédé par RedisCacheService.
 */
export class RedisKeyvStore {
  opts: Record<string, unknown> = {};
  namespace?: string;

  constructor(
    private readonly client: Redis,
    private readonly prefix: string,
  ) {}

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get(key: string): Promise<string | undefined> {
    const value = await this.client.get(this.fullKey(key));
    return value ?? undefined;
  }

  async set(
    key: string,
    value: string,
    ttl?: number,
  ): Promise<boolean> {
    const fullKey = this.fullKey(key);
    if (typeof ttl === 'number' && Number.isFinite(ttl) && ttl > 0) {
      await this.client.set(fullKey, value, 'PX', Math.floor(ttl));
    } else {
      await this.client.set(fullKey, value);
    }
    return true;
  }

  async delete(key: string): Promise<boolean> {
    await this.client.unlink(this.fullKey(key));
    return true;
  }

  async has(key: string): Promise<boolean> {
    const count = await this.client.exists(this.fullKey(key));
    return count === 1;
  }

  /**
   * Supprime toutes les clés du namespace applicatif.
   * SCAN + UNLINK : non bloquant pour Redis (contrairement à KEYS).
   */
  async clear(): Promise<void> {
    await this.deleteByPattern(`${this.prefix}*`);
  }

  /**
   * Suppression par motif (SCAN + UNLINK), réutilisable par l'invalidation
   * ciblée du CacheService.
   */
  async deleteByPattern(pattern: string): Promise<number> {
    let cursor = '0';
    let deleted = 0;
    do {
      const [next, keys] = await this.client.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        200,
      );
      cursor = next;
      if (keys.length > 0) {
        deleted += await this.client.unlink(...keys);
      }
    } while (cursor !== '0');
    return deleted;
  }

  /** Le client est partagé : ne jamais le fermer depuis le store. */
  async disconnect(): Promise<void> {
    // no-op volontaire
  }

  on(event: string, listener: (...args: unknown[]) => void): this {
    if (event === 'error' && typeof this.client.on === 'function') {
      this.client.on('error', listener as never);
    }
    return this;
  }
}
