import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerStorage } from '@nestjs/throttler';

interface StorageRecord {
  totalHits: number;
  timeToExpire: number;
}

/**
 * Advanced rate limiting service with IP-based and user-based throttling
 */
@Injectable()
export class RateLimitingService {
  private readonly logger = new Logger(RateLimitingService.name);
  private readonly storage = new Map<string, StorageRecord>();

  // Track IP addresses with suspicious activity
  private readonly suspiciousIPs = new Map<string, number>();

  // Track user IDs with suspicious activity
  private readonly suspiciousUsers = new Map<number, number>();

  constructor(private readonly configService: ConfigService) {}

  /**
   * Track rate limit hit for analytics and security monitoring
   */
  trackRateLimitHit(ip: string, userId?: number, endpoint?: string): void {
    this.logger.warn(
      `Rate limit exceeded: IP=${ip}, userId=${userId}, endpoint=${endpoint}`,
    );

    // Track suspicious IPs
    const currentIPCount = this.suspiciousIPs.get(ip) || 0;
    this.suspiciousIPs.set(ip, currentIPCount + 1);

    // Track suspicious users
    if (userId) {
      const currentUserCount = this.suspiciousUsers.get(userId) || 0;
      this.suspiciousUsers.set(userId, currentUserCount + 1);
    }

    // Auto-ban logic for repeated offenders
    const ipViolations = this.suspiciousIPs.get(ip);
    if (ipViolations && ipViolations > 100) {
      this.banIP(ip);
    }
  }

  /**
   * Check if an IP is currently banned
   */
  isIPBanned(ip: string): boolean {
    // Implementation would check against a persistent store of banned IPs
    return false;
  }

  /**
   * Ban an IP address for repeated violations
   */
  private banIP(ip: string): void {
    this.logger.warn(
      `Banning IP address for excessive rate limit violations: ${ip}`,
    );
    // Implementation would store this in a persistent store
  }

  /**
   * Get current rate limit status for a key
   */
  async getRateLimitStatus(key: string): Promise<StorageRecord | null> {
    return this.storage.get(key) || null;
  }

  /**
   * Clear rate limit for a specific key
   */
  async clearRateLimit(key: string): Promise<void> {
    this.storage.delete(key);
  }

  /**
   * Get analytics on rate limiting
   */
  getRateLimitAnalytics(): any {
    return {
      totalTrackedIPs: this.suspiciousIPs.size,
      totalTrackedUsers: this.suspiciousUsers.size,
      topOffendingIPs: [...this.suspiciousIPs.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10),
      topOffendingUsers: [...this.suspiciousUsers.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10),
    };
  }

  /**
   * Vérifie si une adresse IP est dans la liste blanche
   */
  isIpWhitelisted(ip: string): boolean {
    const whitelistedIps = this.configService.get<string>(
      'RATE_LIMIT_WHITELIST',
      '',
    );
    return whitelistedIps.split(',').includes(ip);
  }

  /**
   * Obtient la limite de taux pour un endpoint spécifique
   */
  getLimitForEndpoint(endpoint: string): { limit: number; ttl: number } {
    // Limites par défaut
    const defaultLimit = 100;
    const defaultTtl = 60000; // 1 minute

    // Limites spécifiques aux endpoints
    if (endpoint.includes('/auth')) {
      return { limit: 10, ttl: 60000 }; // 10 requêtes par minute
    }

    if (endpoint.includes('/upload')) {
      return { limit: 5, ttl: 60000 }; // 5 requêtes par minute
    }

    return { limit: defaultLimit, ttl: defaultTtl };
  }

  /**
   * Obtient la limite de taux pour un utilisateur spécifique
   */
  getLimitForUser(
    userId: number,
    role: string,
  ): { limit: number; ttl: number } {
    // Limites basées sur le rôle
    switch (role) {
      case 'admin':
        return { limit: 1000, ttl: 60000 }; // 1000 requêtes par minute
      case 'medecin':
        return { limit: 500, ttl: 60000 }; // 500 requêtes par minute
      case 'infirmier':
        return { limit: 200, ttl: 60000 }; // 200 requêtes par minute
      default:
        return { limit: 100, ttl: 60000 }; // 100 requêtes par minute
    }
  }
}
