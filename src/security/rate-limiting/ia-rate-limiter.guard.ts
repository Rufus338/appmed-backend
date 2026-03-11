import {
  Injectable,
  ExecutionContext,
  BadRequestException,
  Logger,
  CanActivate,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

@Injectable()
export class IARateLimiterGuard implements CanActivate {
  private readonly logger = new Logger(IARateLimiterGuard.name);
  private readonly rateLimitMap = new Map<
    string,
    { count: number; resetTime: number }
  >();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(private configService: ConfigService) {
    this.maxRequests = this.configService.get<number>(
      'IA_RATE_LIMIT_MAX_REQUESTS',
      20,
    );
    this.windowMs = this.configService.get<number>(
      'IA_RATE_LIMIT_WINDOW_MS',
      60 * 60 * 1000,
    ); // 1 hour
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as any;

    if (!user) {
      throw new BadRequestException('Utilisateur non authentifié');
    }

    const userId = user.id;
    const userKey = `ia_rate_limit_${userId}`;
    const now = Date.now();

    // Cleanup expired entries periodically
    this.cleanupExpiredEntries(now);

    // Get or create rate limit entry for user
    let rateLimitEntry = this.rateLimitMap.get(userKey);

    if (!rateLimitEntry || now > rateLimitEntry.resetTime) {
      // Create new entry or reset expired one
      rateLimitEntry = {
        count: 0,
        resetTime: now + this.windowMs,
      };
      this.rateLimitMap.set(userKey, rateLimitEntry);
    }

    // Check if limit exceeded
    if (rateLimitEntry.count >= this.maxRequests) {
      const remainingTime = Math.ceil(
        (rateLimitEntry.resetTime - now) / 1000 / 60,
      ); // minutes

      this.logger.warn(
        `Rate limit dépassé pour l'utilisateur ${userId}. ` +
          `${rateLimitEntry.count}/${this.maxRequests} requêtes. ` +
          `Reset dans ${remainingTime} minutes.`,
      );

      throw new BadRequestException(
        `Limite de requêtes IA atteinte (${this.maxRequests} par heure). ` +
          `Réessayez dans ${remainingTime} minutes.`,
      );
    }

    // Increment counter
    rateLimitEntry.count++;

    // Add rate limit headers to response
    const response = context.switchToHttp().getResponse();
    response.setHeader('X-IA-RateLimit-Limit', this.maxRequests);
    response.setHeader(
      'X-IA-RateLimit-Remaining',
      this.maxRequests - rateLimitEntry.count,
    );
    response.setHeader('X-IA-RateLimit-Reset', rateLimitEntry.resetTime);

    this.logger.debug(
      `Requête IA autorisée pour l'utilisateur ${userId}. ` +
        `${rateLimitEntry.count}/${this.maxRequests} requêtes utilisées.`,
    );

    return true;
  }

  /**
   * Clean up expired rate limit entries to prevent memory leaks
   */
  private cleanupExpiredEntries(now: number): void {
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.rateLimitMap.entries()) {
      if (now > entry.resetTime) {
        expiredKeys.push(key);
      }
    }

    expiredKeys.forEach((key) => {
      this.rateLimitMap.delete(key);
    });

    if (expiredKeys.length > 0) {
      this.logger.debug(
        `Nettoyage de ${expiredKeys.length} entrées de rate limiting expirées`,
      );
    }
  }

  /**
   * Get current rate limit status for a user
   */
  getRateLimitStatus(userId: number): {
    count: number;
    limit: number;
    remaining: number;
    resetTime: number;
  } {
    const userKey = `ia_rate_limit_${userId}`;
    const entry = this.rateLimitMap.get(userKey);
    const now = Date.now();

    if (!entry || now > entry.resetTime) {
      return {
        count: 0,
        limit: this.maxRequests,
        remaining: this.maxRequests,
        resetTime: now + this.windowMs,
      };
    }

    return {
      count: entry.count,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - entry.count),
      resetTime: entry.resetTime,
    };
  }

  /**
   * Reset rate limit for a specific user (admin function)
   */
  resetUserRateLimit(userId: number): void {
    const userKey = `ia_rate_limit_${userId}`;
    this.rateLimitMap.delete(userKey);
    this.logger.log(`Rate limit réinitialisé pour l'utilisateur ${userId}`);
  }

  /**
   * Get rate limit statistics
   */
  getStatistics(): {
    totalActiveUsers: number;
    averageUsage: number;
    topUsers: Array<{ userId: string; count: number; remaining: number }>;
  } {
    const now = Date.now();
    const activeEntries = Array.from(this.rateLimitMap.entries())
      .filter(([_, entry]) => now <= entry.resetTime)
      .map(([key, entry]) => ({
        userId: key.replace('ia_rate_limit_', ''),
        count: entry.count,
        remaining: this.maxRequests - entry.count,
      }));

    const totalActiveUsers = activeEntries.length;
    const averageUsage =
      totalActiveUsers > 0
        ? activeEntries.reduce((sum, entry) => sum + entry.count, 0) /
          totalActiveUsers
        : 0;

    const topUsers = activeEntries
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalActiveUsers,
      averageUsage: Math.round(averageUsage * 100) / 100,
      topUsers,
    };
  }
}
