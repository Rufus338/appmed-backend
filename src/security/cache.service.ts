import { Injectable, Logger } from '@nestjs/common';

interface CacheEntry {
  value: any;
  expiresAt: number;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private readonly defaultTTL = 3600; // 1 hour
  private readonly cache = new Map<string, CacheEntry>();

  constructor() {
    // Clean up expired entries every 5 minutes
    setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  /**
   * Set a key-value pair in cache
   */
  async set(key: string, value: any, ttl: number = this.defaultTTL): Promise<void> {
    try {
      const expiresAt = Date.now() + ttl * 1000;
      this.cache.set(key, { value, expiresAt });
      this.logger.debug(`Cache set: ${key}`);
    } catch (error) {
      this.logger.error(`Error setting cache key ${key}:`, error);
    }
  }

  /**
   * Get a value from cache
   */
  async get<T = any>(key: string): Promise<T | null> {
    try {
      const entry = this.cache.get(key);
      if (!entry) {
        return null;
      }

      if (Date.now() > entry.expiresAt) {
        this.cache.delete(key);
        return null;
      }

      this.logger.debug(`Cache hit: ${key}`);
      return entry.value;
    } catch (error) {
      this.logger.error(`Error getting cache key ${key}:`, error);
      return null;
    }
  }

  /**
   * Check if a key exists in cache
   */
  async exists(key: string): Promise<boolean> {
    try {
      const entry = this.cache.get(key);
      if (!entry) {
        return false;
      }

      if (Date.now() > entry.expiresAt) {
        this.cache.delete(key);
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(`Error checking cache key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete a key from cache
   */
  async del(key: string): Promise<void> {
    try {
      this.cache.delete(key);
      this.logger.debug(`Cache deleted: ${key}`);
    } catch (error) {
      this.logger.error(`Error deleting cache key ${key}:`, error);
    }
  }

  /**
   * Delete multiple keys matching a pattern
   */
  async delPattern(pattern: string): Promise<number> {
    try {
      const regex = new RegExp(pattern.replace(/\*/g, '.*'));
      let deletedCount = 0;

      for (const key of this.cache.keys()) {
        if (regex.test(key)) {
          this.cache.delete(key);
          deletedCount++;
        }
      }

      this.logger.debug(`Cache pattern deleted: ${pattern} (${deletedCount} keys)`);
      return deletedCount;
    } catch (error) {
      this.logger.error(`Error deleting cache pattern ${pattern}:`, error);
      return 0;
    }
  }

  /**
   * Get cached query result or execute and cache
   */
  async getCachedQuery<T>(
    key: string,
    queryFn: () => Promise<T>,
    ttl: number = this.defaultTTL,
  ): Promise<T> {
    try {
      // Try to get from cache first
      const cached = await this.get<T>(key);
      if (cached !== null) {
        this.logger.debug(`Cache query hit: ${key}`);
        return cached;
      }

      // Execute query and cache result
      this.logger.debug(`Cache query miss: ${key}`);
      const result = await queryFn();
      await this.set(key, result, ttl);
      
      return result;
    } catch (error) {
      this.logger.error(`Error in cached query ${key}:`, error);
      // Fallback to direct query execution
      return await queryFn();
    }
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern: string): Promise<number> {
    return await this.delPattern(pattern);
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{
    keys: number;
    memory: string;
    hits: number;
    misses: number;
  }> {
    try {
      const keys = this.cache.size;
      const memory = `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`;
      
      return {
        keys,
        memory,
        hits: 0, // Not implemented in this simple version
        misses: 0, // Not implemented in this simple version
      };
    } catch (error) {
      this.logger.error('Error getting cache stats:', error);
      return {
        keys: 0,
        memory: '0MB',
        hits: 0,
        misses: 0,
      };
    }
  }

  /**
   * Clear all cache
   */
  async clearAll(): Promise<void> {
    try {
      this.cache.clear();
      this.logger.log('All cache cleared');
    } catch (error) {
      this.logger.error('Error clearing cache:', error);
    }
  }

  /**
   * Set cache with tags for easier invalidation
   */
  async setWithTags(
    key: string,
    value: any,
    tags: string[],
    ttl: number = this.defaultTTL,
  ): Promise<void> {
    try {
      // Store the value
      await this.set(key, value, ttl);
      
      // Store tags for this key
      const tagKey = `tags:${key}`;
      await this.set(tagKey, tags, ttl);
      
      // Add key to each tag's set
      for (const tag of tags) {
        const tagSetKey = `tag:${tag}`;
        const existingKeys = await this.get<string[]>(tagSetKey) || [];
        existingKeys.push(key);
        await this.set(tagSetKey, existingKeys, ttl);
      }
      
      this.logger.debug(`Cache set with tags: ${key} -> [${tags.join(', ')}]`);
    } catch (error) {
      this.logger.error(`Error setting cache with tags ${key}:`, error);
    }
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateByTags(tags: string[]): Promise<number> {
    try {
      let totalDeleted = 0;
      
      for (const tag of tags) {
        const tagSetKey = `tag:${tag}`;
        const keys = await this.get<string[]>(tagSetKey) || [];
        
        if (keys.length > 0) {
          // Delete all keys associated with this tag
          for (const key of keys) {
            await this.del(key);
            await this.del(`tags:${key}`);
            totalDeleted++;
          }
          
          // Delete tag set
          await this.del(tagSetKey);
        }
      }
      
      this.logger.debug(`Cache invalidated by tags: [${tags.join(', ')}] (${totalDeleted} keys)`);
      return totalDeleted;
    } catch (error) {
      this.logger.error(`Error invalidating cache by tags [${tags.join(', ')}]:`, error);
      return 0;
    }
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      this.logger.debug(`Cleaned up ${cleanedCount} expired cache entries`);
    }
  }
} 