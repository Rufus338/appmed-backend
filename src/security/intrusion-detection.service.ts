import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { RedisCacheService } from '../cache/redis-cache.service';

/**
 * ✅ HAUTE #12: Service de détection d'intrusion (IDS)
 * 
 * Détecte les comportements anormaux et les tentatives d'intrusion:
 * - Nombre anormal de requêtes
 * - Accès à des ressources non autorisées
 * - Patterns suspects (brute force, scanning, etc.)
 * - Alertes en temps réel
 */
interface IntrusionEvent {
  type: 'BRUTE_FORCE' | 'UNAUTHORIZED_ACCESS' | 'RATE_LIMIT_EXCEEDED' | 'SUSPICIOUS_PATTERN';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  userId?: number;
  staffId?: number;
  ip: string;
  userAgent?: string;
  details: Record<string, any>;
  timestamp: Date;
}

@Injectable()
export class IntrusionDetectionService {
  private readonly logger = new Logger(IntrusionDetectionService.name);
  
  // Seuils de détection
  private readonly BRUTE_FORCE_THRESHOLD = 5; // 5 tentatives échouées en 15 minutes
  private readonly RATE_LIMIT_THRESHOLD = 100; // 100 requêtes par minute
  private readonly UNAUTHORIZED_ACCESS_THRESHOLD = 3; // 3 accès refusés en 10 minutes

  // Cache en mémoire pour le tracking (à remplacer par Redis en production)
  private readonly ipAttempts = new Map<string, { count: number; lastAttempt: Date }>();
  private readonly ipRequests = new Map<string, { count: number; windowStart: Date }>();
  private readonly userUnauthorizedAccess = new Map<number, { count: number; lastAccess: Date }>();

  constructor(
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    // ✅ HIGH-02: Redis optionnel — contournement possible si non injecté (repli sur in-memory)
    @Optional() private readonly redisCacheService?: RedisCacheService,
  ) {}

  /**
   * Détecte les anomalies pour un utilisateur/IP/action
   */
  async detectAnomalies(
    userId: number | undefined,
    staffId: number | undefined,
    ip: string,
    action: string,
    success: boolean,
    userAgent?: string,
  ): Promise<IntrusionEvent | null> {
    const now = new Date();

    // 1. Détection de brute force (tentatives de connexion échouées)
    if (action === 'LOGIN' && !success) {
      const event = await this.detectBruteForce(ip, userAgent);
      if (event) return event;
    }

    // 2. Détection de rate limiting excessif
    const rateLimitEvent = await this.detectRateLimitExceeded(ip, userAgent);
    if (rateLimitEvent) return rateLimitEvent;

    // 3. Détection d'accès non autorisés répétés
    if (!success && (userId || staffId)) {
      const event = await this.detectUnauthorizedAccess(
        userId || staffId || 0,
        ip,
        action,
        userAgent,
      );
      if (event) return event;
    }

    // 4. Détection de patterns suspects
    const suspiciousEvent = await this.detectSuspiciousPattern(
      ip,
      action,
      userAgent,
    );
    if (suspiciousEvent) return suspiciousEvent;

    return null;
  }

  /**
   * Détecte les tentatives de brute force
   * ✅ HIGH-02: Compteurs Redis (multi-instances) avec repli sur in-memory
   */
  private async detectBruteForce(
    ip: string,
    userAgent?: string,
  ): Promise<IntrusionEvent | null> {
    const now = new Date();

    // ✅ Essayer Redis en premier (sûr en multi-instances)
    if (this.redisCacheService) {
      const redisKey = `ids:brute:${ip}`;
      const count = await this.redisCacheService.incr(redisKey, { ttl: 900, prefix: '' });
      if (count > 0) {
        if (count >= this.BRUTE_FORCE_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'BRUTE_FORCE',
            severity: 'HIGH',
            ip,
            userAgent,
            details: { attempts: count, window: '15 minutes', backend: 'redis' },
            timestamp: now,
          };
          await this.logIntrusionEvent(event);
          await this.redisCacheService.del(redisKey, { prefix: '' });
          return event;
        }
        return null;
      }
      // Redis désactivé ou erreur (count === 0) → repli sur in-memory
    }

    // Repli in-memory (développement ou Redis indisponible)
    const key = `brute_force_${ip}`;
    const existing = this.ipAttempts.get(key);

    if (existing) {
      const timeDiff = now.getTime() - existing.lastAttempt.getTime();
      const windowMs = 15 * 60 * 1000; // 15 minutes

      if (timeDiff < windowMs) {
        existing.count++;
        if (existing.count >= this.BRUTE_FORCE_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'BRUTE_FORCE',
            severity: 'HIGH',
            ip,
            userAgent,
            details: {
              attempts: existing.count,
              window: '15 minutes',
            },
            timestamp: now,
          };

          await this.logIntrusionEvent(event);
          this.ipAttempts.delete(key); // Reset après détection
          return event;
        }
      } else {
        // Fenêtre expirée, reset
        this.ipAttempts.set(key, { count: 1, lastAttempt: now });
      }
    } else {
      this.ipAttempts.set(key, { count: 1, lastAttempt: now });
    }

    return null;
  }

  /**
   * Détecte le dépassement de rate limit
   * ✅ HIGH-02: Compteurs Redis (multi-instances) avec repli sur in-memory
   */
  private async detectRateLimitExceeded(
    ip: string,
    userAgent?: string,
  ): Promise<IntrusionEvent | null> {
    const now = new Date();

    // ✅ Essayer Redis en premier
    if (this.redisCacheService) {
      const redisKey = `ids:rate:${ip}`;
      const count = await this.redisCacheService.incr(redisKey, { ttl: 60, prefix: '' });
      if (count > 0) {
        if (count >= this.RATE_LIMIT_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'RATE_LIMIT_EXCEEDED',
            severity: 'MEDIUM',
            ip,
            userAgent,
            details: { requests: count, window: '1 minute', backend: 'redis' },
            timestamp: now,
          };
          await this.logIntrusionEvent(event);
          await this.redisCacheService.del(redisKey, { prefix: '' });
          return event;
        }
        return null;
      }
      // Redis désactivé ou erreur → repli sur in-memory
    }

    // Repli in-memory
    const key = `rate_limit_${ip}`;
    const existing = this.ipRequests.get(key);

    if (existing) {
      const timeDiff = now.getTime() - existing.windowStart.getTime();
      const windowMs = 60 * 1000; // 1 minute

      if (timeDiff < windowMs) {
        existing.count++;
        if (existing.count >= this.RATE_LIMIT_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'RATE_LIMIT_EXCEEDED',
            severity: 'MEDIUM',
            ip,
            userAgent,
            details: {
              requests: existing.count,
              window: '1 minute',
            },
            timestamp: now,
          };

          await this.logIntrusionEvent(event);
          this.ipRequests.delete(key);
          return event;
        }
      } else {
        // Nouvelle fenêtre
        this.ipRequests.set(key, { count: 1, windowStart: now });
      }
    } else {
      this.ipRequests.set(key, { count: 1, windowStart: now });
    }

    return null;
  }

  /**
   * Détecte les accès non autorisés répétés
   * ✅ HIGH-02: Compteurs Redis (multi-instances) avec repli sur in-memory
   */
  private async detectUnauthorizedAccess(
    userId: number,
    ip: string,
    action: string,
    userAgent?: string,
  ): Promise<IntrusionEvent | null> {
    const now = new Date();

    // ✅ Essayer Redis en premier
    if (this.redisCacheService) {
      const redisKey = `ids:unauth:${userId}`;
      const count = await this.redisCacheService.incr(redisKey, { ttl: 600, prefix: '' });
      if (count > 0) {
        if (count >= this.UNAUTHORIZED_ACCESS_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'UNAUTHORIZED_ACCESS',
            severity: 'HIGH',
            userId,
            ip,
            userAgent,
            details: { failedAttempts: count, action, window: '10 minutes', backend: 'redis' },
            timestamp: now,
          };
          await this.logIntrusionEvent(event);
          await this.redisCacheService.del(redisKey, { prefix: '' });
          return event;
        }
        return null;
      }
      // Redis désactivé ou erreur → repli sur in-memory
    }

    // Repli in-memory
    const key = `unauthorized_${userId}`;
    const existing = this.userUnauthorizedAccess.get(userId);

    if (existing) {
      const timeDiff = now.getTime() - existing.lastAccess.getTime();
      const windowMs = 10 * 60 * 1000; // 10 minutes

      if (timeDiff < windowMs) {
        existing.count++;
        if (existing.count >= this.UNAUTHORIZED_ACCESS_THRESHOLD) {
          const event: IntrusionEvent = {
            type: 'UNAUTHORIZED_ACCESS',
            severity: 'HIGH',
            userId,
            ip,
            userAgent,
            details: {
              failedAttempts: existing.count,
              action,
              window: '10 minutes',
            },
            timestamp: now,
          };

          await this.logIntrusionEvent(event);
          this.userUnauthorizedAccess.delete(userId);
          return event;
        }
      } else {
        // Fenêtre expirée, reset
        this.userUnauthorizedAccess.set(userId, { count: 1, lastAccess: now });
      }
    } else {
      this.userUnauthorizedAccess.set(userId, { count: 1, lastAccess: now });
    }

    return null;
  }

  /**
   * Détecte les patterns suspects
   */
  private async detectSuspiciousPattern(
    ip: string,
    action: string,
    userAgent?: string,
  ): Promise<IntrusionEvent | null> {
    // Détection de user agents suspects
    const suspiciousUserAgents = [
      'sqlmap',
      'nikto',
      'nmap',
      'masscan',
      'scanner',
      'bot',
      'crawler',
    ];

    if (userAgent) {
      const lowerUserAgent = userAgent.toLowerCase();
      const isSuspicious = suspiciousUserAgents.some((pattern) =>
        lowerUserAgent.includes(pattern),
      );

      if (isSuspicious) {
        const event: IntrusionEvent = {
          type: 'SUSPICIOUS_PATTERN',
          severity: 'MEDIUM',
          ip,
          userAgent,
          details: {
            pattern: 'suspicious_user_agent',
            detected: userAgent,
          },
          timestamp: new Date(),
        };

        await this.logIntrusionEvent(event);
        return event;
      }
    }

    return null;
  }

  /**
   * Log un événement d'intrusion
   */
  private async logIntrusionEvent(event: IntrusionEvent): Promise<void> {
    // Logger avec Logger standard (AppLogger nécessiterait injection)
    this.logger.warn(`🚨 Intrusion détectée: ${event.type}`, {
      type: event.type,
      severity: event.severity,
      ip: event.ip,
      userAgent: event.userAgent,
      details: event.details,
    });

    // Audit log
    await this.auditService.logAsync({
      userId: event.userId,
      staffId: event.staffId,
      action: AuditAction.SECURITY_VIOLATION,
      resourceType: AuditResourceType.USER,
      endpoint: '/security/intrusion',
      httpMethod: 'POST',
      ipAddress: event.ip,
      userAgent: event.userAgent,
      success: false,
      metadata: {
        intrusionType: event.type,
        severity: event.severity,
        details: event.details,
      },
    });

    // Alertes critiques
    if (event.severity === 'CRITICAL' || event.severity === 'HIGH') {
      this.logger.error(`🚨 ALERTE INTRUSION: ${event.type}`, {
        severity: event.severity,
        ip: event.ip,
        userId: event.userId,
        staffId: event.staffId,
        details: event.details,
      });
    }
  }

  /**
   * Nettoie les caches expirés (à appeler périodiquement)
   */
  async cleanupExpiredEntries(): Promise<void> {
    const now = new Date();
    const maxAge = 60 * 60 * 1000; // 1 heure

    // Nettoyer ipAttempts
    for (const [key, value] of this.ipAttempts.entries()) {
      if (now.getTime() - value.lastAttempt.getTime() > maxAge) {
        this.ipAttempts.delete(key);
      }
    }

    // Nettoyer ipRequests
    for (const [key, value] of this.ipRequests.entries()) {
      if (now.getTime() - value.windowStart.getTime() > maxAge) {
        this.ipRequests.delete(key);
      }
    }

    // Nettoyer userUnauthorizedAccess
    for (const [key, value] of this.userUnauthorizedAccess.entries()) {
      if (now.getTime() - value.lastAccess.getTime() > maxAge) {
        this.userUnauthorizedAccess.delete(key);
      }
    }
  }
}

