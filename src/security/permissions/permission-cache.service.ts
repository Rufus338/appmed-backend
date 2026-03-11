import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cache } from 'cache-manager';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { StaffRole } from '../../staff/staff.entity';
import { UserRole } from '../../user/user.entity';

export interface UserPermissions {
  userId: number;
  userRole: UserRole;
  staffId?: number;
  staffRole?: StaffRole;
  structureId: number;
  permissions: string[];
  canAccessPatients: number[]; // Patient IDs user can access
  canAccessStructures: number[]; // Structure IDs user can access
  lastUpdated: Date;
}

export interface PermissionCacheKey {
  userId: number;
  staffId?: number;
  action: string;
  resourceType: string;
  resourceId?: number;
}

@Injectable()
export class PermissionCacheService {
  private readonly logger = new Logger(PermissionCacheService.name);
  private readonly CACHE_TTL = 300; // 5 minutes in seconds
  private readonly CACHE_PREFIX = 'permissions:';

  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private configService: ConfigService,
  ) {}

  /**
   * Get cached user permissions
   */
  async getUserPermissions(
    userId: number,
    staffId?: number,
  ): Promise<UserPermissions | null> {
    try {
      const cacheKey = this.buildUserPermissionKey(userId, staffId);
      const cached = await this.cacheManager.get<UserPermissions>(cacheKey);

      if (cached) {
        this.logger.debug(`Cache hit for user permissions: ${cacheKey}`);
        return cached;
      }

      this.logger.debug(`Cache miss for user permissions: ${cacheKey}`);
      return null;
    } catch (error) {
      this.logger.error('Failed to get user permissions from cache', error);
      return null;
    }
  }

  /**
   * Cache user permissions
   */
  async setUserPermissions(permissions: UserPermissions): Promise<void> {
    try {
      const cacheKey = this.buildUserPermissionKey(
        permissions.userId,
        permissions.staffId,
      );

      await this.cacheManager.set(
        cacheKey,
        {
          ...permissions,
          lastUpdated: new Date(),
        },
        this.CACHE_TTL * 1000, // Convert to milliseconds
      );

      this.logger.debug(`Cached user permissions: ${cacheKey}`);
    } catch (error) {
      this.logger.error('Failed to cache user permissions', error);
    }
  }

  /**
   * Check specific permission with caching
   */
  async checkPermission(
    userId: number,
    action: string,
    resourceType: string,
    resourceId?: number,
    staffId?: number,
  ): Promise<boolean | null> {
    try {
      const keyData: any = {
        userId,
        action,
        resourceType,
      };

      if (staffId) {
        keyData.staffId = staffId;
      }
      if (resourceId) {
        keyData.resourceId = resourceId;
      }

      const cacheKey = this.buildPermissionKey(keyData);

      const cached = await this.cacheManager.get<boolean>(cacheKey);

      if (cached !== undefined) {
        this.logger.debug(`Cache hit for permission: ${cacheKey} = ${cached}`);
        return cached;
      }

      this.logger.debug(`Cache miss for permission: ${cacheKey}`);
      return null;
    } catch (error) {
      this.logger.error('Failed to check permission from cache', error);
      return null;
    }
  }

  /**
   * Cache specific permission result
   */
  async setPermission(
    userId: number,
    action: string,
    resourceType: string,
    allowed: boolean,
    resourceId?: number,
    staffId?: number,
  ): Promise<void> {
    try {
      const keyData: any = {
        userId,
        action,
        resourceType,
      };

      if (staffId) {
        keyData.staffId = staffId;
      }
      if (resourceId) {
        keyData.resourceId = resourceId;
      }

      const cacheKey = this.buildPermissionKey(keyData);

      await this.cacheManager.set(
        cacheKey,
        allowed,
        this.CACHE_TTL * 1000, // Convert to milliseconds
      );

      this.logger.debug(`Cached permission: ${cacheKey} = ${allowed}`);
    } catch (error) {
      this.logger.error('Failed to cache permission', error);
    }
  }

  /**
   * Invalidate user permissions cache
   */
  async invalidateUserPermissions(
    userId: number,
    staffId?: number,
  ): Promise<void> {
    try {
      const patterns = [
        this.buildUserPermissionKey(userId, staffId),
        `${this.CACHE_PREFIX}perm:${userId}:*`,
      ];

      if (staffId) {
        patterns.push(`${this.CACHE_PREFIX}perm:${userId}:${staffId}:*`);
      }

      await Promise.all(
        patterns.map((pattern) => this.invalidateByPattern(pattern)),
      );

      this.logger.debug(
        `Invalidated permissions cache for user ${userId}, staff ${staffId}`,
      );
    } catch (error) {
      this.logger.error('Failed to invalidate user permissions cache', error);
    }
  }

  /**
   * Invalidate all permissions for a specific resource
   */
  async invalidateResourcePermissions(
    resourceType: string,
    resourceId?: number,
  ): Promise<void> {
    try {
      const pattern = resourceId
        ? `${this.CACHE_PREFIX}perm:*:${resourceType}:${resourceId}`
        : `${this.CACHE_PREFIX}perm:*:${resourceType}:*`;

      await this.invalidateByPattern(pattern);

      this.logger.debug(
        `Invalidated permissions cache for resource ${resourceType}:${resourceId}`,
      );
    } catch (error) {
      this.logger.error(
        'Failed to invalidate resource permissions cache',
        error,
      );
    }
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    totalKeys: number;
    userPermissions: number;
    specificPermissions: number;
    memoryUsage?: string;
  }> {
    try {
      // This would need to be implemented based on your Redis client
      // For now, return basic stats
      return {
        totalKeys: 0,
        userPermissions: 0,
        specificPermissions: 0,
        memoryUsage: 'N/A',
      };
    } catch (error) {
      this.logger.error('Failed to get cache stats', error);
      return {
        totalKeys: 0,
        userPermissions: 0,
        specificPermissions: 0,
        memoryUsage: 'Error',
      };
    }
  }

  /**
   * Clear all permissions cache
   */
  async clearAll(): Promise<void> {
    try {
      await this.invalidateByPattern(`${this.CACHE_PREFIX}*`);
      this.logger.log('Cleared all permissions cache');
    } catch (error) {
      this.logger.error('Failed to clear permissions cache', error);
    }
  }

  /**
   * Warm up cache for active users
   */
  async warmUpCache(activeUserIds: number[]): Promise<void> {
    try {
      this.logger.log(`Warming up cache for ${activeUserIds.length} users`);

      // This would typically fetch permissions from database and cache them
      // Implementation would depend on your permission loading logic

      this.logger.log('Cache warm-up completed');
    } catch (error) {
      this.logger.error('Failed to warm up cache', error);
    }
  }

  /**
   * Build cache key for user permissions
   */
  private buildUserPermissionKey(userId: number, staffId?: number): string {
    const suffix = staffId ? `:staff:${staffId}` : '';
    return `${this.CACHE_PREFIX}user:${userId}${suffix}`;
  }

  /**
   * Build cache key for specific permission
   */
  private buildPermissionKey(key: PermissionCacheKey): string {
    const { userId, staffId, action, resourceType, resourceId } = key;
    const staffSuffix = staffId ? `:${staffId}` : '';
    const resourceSuffix = resourceId ? `:${resourceId}` : '';

    return `${this.CACHE_PREFIX}perm:${userId}${staffSuffix}:${action}:${resourceType}${resourceSuffix}`;
  }

  /**
   * Invalidate cache keys by pattern (implementation depends on Redis client)
   */
  private async invalidateByPattern(pattern: string): Promise<void> {
    try {
      // This is a simplified implementation
      // In a real Redis implementation, you would use SCAN + DEL or a Lua script
      await this.cacheManager.del(pattern);
    } catch (error) {
      this.logger.error(`Failed to invalidate pattern ${pattern}`, error);
    }
  }

  /**
   * Check if cache is healthy
   */
  async healthCheck(): Promise<boolean> {
    try {
      const testKey = `${this.CACHE_PREFIX}health:${Date.now()}`;
      await this.cacheManager.set(testKey, 'test', 1000);
      const retrieved = await this.cacheManager.get(testKey);
      await this.cacheManager.del(testKey);

      return retrieved === 'test';
    } catch (error) {
      this.logger.error('Cache health check failed', error);
      return false;
    }
  }
}
