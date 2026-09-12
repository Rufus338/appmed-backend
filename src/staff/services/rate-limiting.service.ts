import { Injectable, Logger, HttpException, HttpStatus, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

/**
 * Configuration de limites par endpoint
 */
export interface RateLimitConfig {
  endpoint: string;
  maxRequests: number;
  windowSeconds: number; // Fenêtre de temps
}

/**
 * 🛡️ RateLimitingService - Protection contre les abus
 *
 * SÉCURITÉ:
 * - Limiter spam d'invitations (ex: 50/jour par admin)
 * - Limiter tentatives accept-invitation (ex: 10/heure par IP)
 * - Limiter resend-invitation (ex: 3/jour par email)
 * - Basé sur Redis pour performance
 * - Support multi-clé (userId, IP, email)
 *
 * USAGE:
 * - En Guard avant controller
 * - Ou en service pour vérification manuelle
 *
 * EXEMPLE:
 * const allowed = await this.rateLimiter.checkLimit(
 *   'invite-staff',
 *   adminId,
 *   50,
 *   86400  // 1 jour
 * );
 * if (!allowed) throw new TooManyRequestsException();
 */
@Injectable()
export class RateLimitingService {
  private readonly logger = new Logger(RateLimitingService.name);
  private readonly PREFIX = 'ratelimit:';

  // Limites par endpoint (en secondes et nombre de requêtes)
  private readonly LIMITS: Record<string, RateLimitConfig> = {
    'invite-staff': { endpoint: 'POST /staff/invite', maxRequests: 50, windowSeconds: 86400 }, // 50/jour
    'accept-invitation': { endpoint: 'POST /staff/accept-invitation', maxRequests: 10, windowSeconds: 3600 }, // 10/heure
    'resend-invitation': { endpoint: 'POST /staff/invitations/:id/resend', maxRequests: 3, windowSeconds: 86400 }, // 3/jour
    'complete-identity': { endpoint: 'POST /staff/:id/complete-identity', maxRequests: 10, windowSeconds: 3600 }, // 10/heure
    // ✅ Nouveaux endpoints (création directe / rattachement multi-hôpitaux)
    'direct-create': { endpoint: 'POST /staff/direct', maxRequests: 50, windowSeconds: 86400 }, // 50/jour/admin
    'attach-staff': { endpoint: 'POST /staff/attach', maxRequests: 30, windowSeconds: 86400 }, // 30/jour/admin
    'directory-search': { endpoint: 'GET /staff/directory/search', maxRequests: 20, windowSeconds: 3600 }, // 20/h/admin
    // ✅ Throttle CIBLÉ (anti-énumération cross-tenant, cumulé tous hôpitaux)
    'directory-search-target': { endpoint: 'GET /staff/directory/search#target', maxRequests: 5, windowSeconds: 3600 }, // 5/h/identifiant cible
    'otp-target': { endpoint: 'POST /auth/phone/request-otp#target', maxRequests: 5, windowSeconds: 900 }, // 5/15min/numéro cible
    'otp-verify-target': { endpoint: 'POST /auth/phone/verify-otp#target', maxRequests: 10, windowSeconds: 900 }, // 10/15min/numéro cible
  };

  constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) {}

  /**
   * Vérifier si une requête est autorisée
   *
   * @param endpoint - Clé d'endpoint
   * @param identifier - Clé d'identifiant (userId, IP, email, etc)
   * @param maxRequests - Nombre max de requêtes (optionnel, utilise config)
   * @param windowSeconds - Fenêtre de temps en secondes (optionnel, utilise config)
   * @returns true si autorisé, false si dépassé
   * @throws TooManyRequestsException si dépassé
   */
  async checkAndIncrement(
    endpoint: string,
    identifier: string,
    maxRequests?: number,
    windowSeconds?: number,
    throwError: boolean = true
  ): Promise<boolean> {
    const config = this.LIMITS[endpoint];
    if (!config && !maxRequests) {
      // Pas de limite configurée
      return true;
    }

    const limit = maxRequests || config!.maxRequests;
    const window = windowSeconds || config!.windowSeconds;

    const key = `${this.PREFIX}${endpoint}:${identifier}`;

    try {
      const current = (await this.cacheManager.get<number>(key)) || 0;

      if (current >= limit) {
        if (throwError) {
          this.logger.warn(
            `❌ Rate limit dépassé: ${endpoint} → ${identifier} (${current}/${limit})`
          );
          throw new HttpException(
            `Trop de requêtes. Limité à ${limit} requêtes par ${window}s.`,
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        return false;
      }

      // Incrémenter
      await this.cacheManager.set(key, current + 1, window * 1000);

      this.logger.debug(
        `⏱️ Rate limit check: ${endpoint} → ${identifier} (${current + 1}/${limit})`
      );

      return true;
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.TOO_MANY_REQUESTS
      )
        throw error;

      this.logger.error(`❌ Erreur rate limiting: ${error}`);
      // En cas d'erreur, laisser passer (fail open)
      return true;
    }
  }

  /**
   * Vérifier SANS incrémenter (juste pour info)
   */
  async getCount(endpoint: string, identifier: string): Promise<number> {
    const key = `${this.PREFIX}${endpoint}:${identifier}`;
    return (await this.cacheManager.get<number>(key)) || 0;
  }

  /**
   * Réinitialiser le compteur
   */
  async reset(endpoint: string, identifier: string): Promise<void> {
    const key = `${this.PREFIX}${endpoint}:${identifier}`;
    await this.cacheManager.del(key);
    this.logger.log(`🔄 Rate limit réinitialisé: ${endpoint} → ${identifier}`);
  }

  /**
   * Obtenir configuration limite
   */
  getConfig(endpoint: string): RateLimitConfig | undefined {
    return this.LIMITS[endpoint];
  }

  /**
   * Ajouter/modifier configuration
   */
  setConfig(endpoint: string, config: RateLimitConfig): void {
    this.LIMITS[endpoint] = config;
    this.logger.log(`✅ Config rate limit mise à jour: ${endpoint}`);
  }
}
