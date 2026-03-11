import { Injectable, ExecutionContext, Inject, Logger } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
  ThrottlerException,
} from '@nestjs/throttler';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../../staff/staff.entity';
import { UserRole } from '../../user/user.entity';

export const THROTTLE_SKIP_KEY = 'throttle_skip';
export const THROTTLE_LIMIT_KEY = 'throttle_limit';

export interface ThrottleConfig {
  limit: number;
  ttl: number;
  skipIf?: (context: ExecutionContext) => boolean;
}

/**
 * Decorator to set custom throttle limits for specific endpoints
 */
export const ThrottleCustom = (config: ThrottleConfig) => {
  return (
    target: any,
    propertyKey?: string,
    descriptor?: PropertyDescriptor,
  ) => {
    const Reflector = require('@nestjs/core').Reflector;
    Reflector.set(THROTTLE_LIMIT_KEY, config, target, propertyKey);
  };
};

/**
 * Decorator to skip throttling for specific endpoints
 */
export const SkipThrottle = () => {
  return (
    target: any,
    propertyKey?: string,
    descriptor?: PropertyDescriptor,
  ) => {
    const Reflector = require('@nestjs/core').Reflector;
    Reflector.set(THROTTLE_SKIP_KEY, true, target, propertyKey);
  };
};

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  constructor(
    reflector: Reflector,
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
  ) {
    super(options, storageService, reflector);
  }

  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    // Check if throttling should be skipped for this endpoint
    const skipThrottle = this.getReflector().get<boolean>(
      THROTTLE_SKIP_KEY,
      context.getHandler(),
    );

    if (skipThrottle) {
      return true;
    }

    // Skip for health checks
    const request = context.switchToHttp().getRequest();
    if (request.url.includes('/health')) {
      return true;
    }

    // Skip for admin users on internal endpoints
    const user = request.user;
    if (user?.role === UserRole.ADMIN && this.isInternalEndpoint(request.url)) {
      return true;
    }

    return false;
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    // Use combination of IP and user ID for more accurate tracking
    const userId = req.user?.id || 'anonymous';
    const ip = req.ip || req.connection?.remoteAddress;
    return `${ip}:${userId}`;
  }

  protected getThrottlerOptions(context: ExecutionContext) {
    // Utiliser le reflector de la classe parent
    const customConfig = this.getReflector().get<ThrottleConfig>(
      THROTTLE_LIMIT_KEY,
      context.getHandler(),
    );

    if (customConfig) {
      // Check if custom skip condition is met
      if (customConfig.skipIf && customConfig.skipIf(context)) {
        return [];
      }

      return [
        {
          ttl: customConfig.ttl,
          limit: customConfig.limit,
        },
      ];
    }

    // Get default options based on user role and endpoint
    const request = context.switchToHttp().getRequest();
    const { limit, ttl } = this.getDefaultLimits(request);

    return [{ ttl, limit }];
  }

  // Méthode pour accéder au reflector
  private getReflector(): Reflector {
    return Reflect.get(this, 'reflector');
  }

  /**
   * Get default rate limits based on user role and endpoint type
   */
  private getDefaultLimits(request: any): { limit: number; ttl: number } {
    const url = request.url.toLowerCase();
    const method = request.method.toUpperCase();
    const user = request.user;
    const staff = request.staff;

    // Admin users get higher limits
    if (user?.role === UserRole.ADMIN) {
      return { limit: 1000, ttl: 60000 }; // 1000 requests per minute
    }

    // Staff get different limits based on role
    if (staff?.role) {
      switch (staff.role) {
        case StaffRole.MEDECIN:
          return { limit: 500, ttl: 60000 }; // 500 requests per minute
        case StaffRole.ADMIN_LOCAL:
          return { limit: 300, ttl: 60000 }; // 300 requests per minute
        case StaffRole.SECRETAIRE:
          return { limit: 200, ttl: 60000 }; // 200 requests per minute
        case StaffRole.INFIRMIER:
        case StaffRole.LABO:
          return { limit: 150, ttl: 60000 }; // 150 requests per minute
        default:
          return { limit: 100, ttl: 60000 }; // 100 requests per minute
      }
    }

    // Endpoint-specific limits
    if (this.isAuthEndpoint(url)) {
      return { limit: 10, ttl: 60000 }; // 10 login attempts per minute
    }

    if (this.isExportEndpoint(url)) {
      return { limit: 5, ttl: 300000 }; // 5 exports per 5 minutes
    }

    if (this.isUploadEndpoint(url)) {
      return { limit: 20, ttl: 60000 }; // 20 uploads per minute
    }

    if (this.isStatsEndpoint(url)) {
      return { limit: 30, ttl: 60000 }; // 30 stats requests per minute
    }

    // Write operations are more limited
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return { limit: 50, ttl: 60000 }; // 50 write operations per minute
    }

    // Read operations (GET)
    return { limit: 200, ttl: 60000 }; // 200 read operations per minute
  }

  /**
   * Enhanced throttle exception with more details
   */
  protected throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: { limit: number; ttl: number },
  ): Promise<void> {
    const request = context.switchToHttp().getRequest();
    const message = `Rate limit exceeded. Maximum ${throttlerLimitDetail.limit} requests per ${throttlerLimitDetail.ttl / 1000} seconds allowed.`;

    throw new ThrottlerException(message);
  }

  /**
   * Check if endpoint is authentication related
   */
  private isAuthEndpoint(url: string): boolean {
    return (
      url.includes('/auth/') ||
      url.includes('/login') ||
      url.includes('/register')
    );
  }

  /**
   * Check if endpoint is export related
   */
  private isExportEndpoint(url: string): boolean {
    return url.includes('/export') || url.includes('/download');
  }

  /**
   * Check if endpoint is upload related
   */
  private isUploadEndpoint(url: string): boolean {
    return url.includes('/upload') || url.includes('/files');
  }

  /**
   * Check if endpoint is stats/dashboard related
   */
  private isStatsEndpoint(url: string): boolean {
    return (
      url.includes('/stats') ||
      url.includes('/dashboard') ||
      url.includes('/metrics')
    );
  }

  /**
   * Check if endpoint is internal/admin only
   */
  private isInternalEndpoint(url: string): boolean {
    return (
      url.includes('/admin') ||
      url.includes('/internal') ||
      url.includes('/system')
    );
  }
}
