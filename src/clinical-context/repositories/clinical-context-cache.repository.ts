import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { RedisCacheService } from '../../cache/redis-cache.service';

@Injectable()
export class ClinicalContextCacheRepository {
  private readonly logger = new Logger(ClinicalContextCacheRepository.name);
  private readonly localVersions = new Map<string, number>();

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @Optional() private readonly redisCacheService?: RedisCacheService,
  ) {}

  async getPatientContext<T>(
    tenantId: number,
    patientId: number,
    scopeKey: string,
  ): Promise<T | null> {
    const version = await this.getVersion(tenantId, patientId);
    const key = this.buildDataKey(tenantId, patientId, scopeKey, version);

    const memoryCached = await this.cacheManager.get<T>(key);
    if (memoryCached !== undefined && memoryCached !== null) {
      return memoryCached;
    }

    const redisCached = await this.safeRedisGet<T>(key);
    if (redisCached !== null && redisCached !== undefined) {
      await this.cacheManager.set(key, redisCached, 60 * 1000);
      return redisCached;
    }

    return null;
  }

  async setPatientContext<T>(
    tenantId: number,
    patientId: number,
    scopeKey: string,
    value: T,
    ttlMs: number,
  ): Promise<void> {
    const version = await this.getVersion(tenantId, patientId);
    const key = this.buildDataKey(tenantId, patientId, scopeKey, version);

    await this.cacheManager.set(key, value, ttlMs);
    await this.safeRedisSet(key, value, Math.max(1, Math.ceil(ttlMs / 1000)));
  }

  async bumpVersion(tenantId: number, patientId: number): Promise<number> {
    const versionKey = this.buildVersionKey(tenantId, patientId);

    const redisValue = await this.safeRedisIncr(versionKey);
    if (redisValue > 0) {
      this.localVersions.set(versionKey, redisValue);
      return redisValue;
    }

    const nextValue = (this.localVersions.get(versionKey) ?? 1) + 1;
    this.localVersions.set(versionKey, nextValue);
    await this.cacheManager.set(versionKey, nextValue, 24 * 60 * 60 * 1000);
    return nextValue;
  }

  private async getVersion(
    tenantId: number,
    patientId: number,
  ): Promise<number> {
    const versionKey = this.buildVersionKey(tenantId, patientId);

    const memoryVersion = await this.cacheManager.get<number>(versionKey);
    if (typeof memoryVersion === 'number' && Number.isFinite(memoryVersion)) {
      this.localVersions.set(versionKey, memoryVersion);
      return memoryVersion;
    }

    const redisVersion = await this.safeRedisGet<number>(versionKey);
    if (typeof redisVersion === 'number' && Number.isFinite(redisVersion)) {
      this.localVersions.set(versionKey, redisVersion);
      await this.cacheManager.set(
        versionKey,
        redisVersion,
        24 * 60 * 60 * 1000,
      );
      return redisVersion;
    }

    const localVersion = this.localVersions.get(versionKey) ?? 1;
    this.localVersions.set(versionKey, localVersion);
    await this.cacheManager.set(versionKey, localVersion, 24 * 60 * 60 * 1000);
    return localVersion;
  }

  private buildVersionKey(tenantId: number, patientId: number): string {
    return `clinical-context:v1:tenant:${tenantId}:patient:${patientId}:version`;
  }

  private buildDataKey(
    tenantId: number,
    patientId: number,
    scopeKey: string,
    version: number,
  ): string {
    return `clinical-context:v1:tenant:${tenantId}:patient:${patientId}:scope:${scopeKey}:version:${version}`;
  }

  private async safeRedisGet<T>(key: string): Promise<T | null> {
    if (!this.redisCacheService) {
      return null;
    }

    try {
      return await this.redisCacheService.get<T>(key);
    } catch (error) {
      this.logger.debug(
        `Redis GET ignoré pour ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async safeRedisSet(
    key: string,
    value: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    if (!this.redisCacheService) {
      return;
    }

    try {
      await this.redisCacheService.set(key, value, { ttl: ttlSeconds });
    } catch (error) {
      this.logger.debug(
        `Redis SET ignoré pour ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async safeRedisIncr(key: string): Promise<number> {
    if (!this.redisCacheService) {
      return 0;
    }

    try {
      return await this.redisCacheService.incr(key, { ttl: 24 * 60 * 60 });
    } catch (error) {
      this.logger.debug(
        `Redis INCR ignoré pour ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    }
  }
}
