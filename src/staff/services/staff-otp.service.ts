import { Injectable, Logger, BadRequestException, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import * as argon2 from 'argon2';
import { createHash, randomInt } from 'crypto';
import { RateLimitingService } from './rate-limiting.service';

export type OtpPurpose = 'ACTIVATION' | 'ATTACH' | 'RESET';

interface StoredOtp {
  hash: string;
  attempts: number;
  createdAt: number;
  expiresAt: number;
  purpose: OtpPurpose;
}

export interface IssueOtpResult {
  /** ⚠️ À ne transmettre à l'admin QUE pour le canal CODE, jamais loggué. */
  code: string;
  expiresAt: Date;
}

/**
 * 🔢 StaffOtpService
 *
 * Génération/validation d'OTP à usage unique pour l'activation de compte et
 * le rattachement d'un profil existant à un nouvel hôpital.
 *
 * Sécurité:
 * - Code à 6 chiffres généré via `crypto.randomInt` (CSPRNG).
 * - Stockage du HASH Argon2 uniquement (jamais le code en clair).
 * - TTL court (10 min par défaut), usage unique.
 * - Nombre de tentatives limité (5) puis invalidation.
 * - Throttle CIBLÉ par identifiant destinataire, cumulé cross-tenant
 *   (indépendant du throttle par admin appelant) — point 4.
 */
@Injectable()
export class StaffOtpService {
  private readonly logger = new Logger(StaffOtpService.name);
  private readonly PREFIX = 'staff-otp:';
  private readonly TTL_SECONDS = 600; // 10 min
  private readonly MAX_ATTEMPTS = 5;

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly rateLimiter: RateLimitingService,
  ) {}

  private key(identifier: string, purpose: OtpPurpose): string {
    const hash = createHash('sha256')
      .update(`${purpose}:${identifier}`)
      .digest('hex');
    return `${this.PREFIX}${hash}`;
  }

  /**
   * Émet un OTP pour un identifiant destinataire.
   * Applique le throttle ciblé AVANT génération.
   */
  async issue(identifier: string, purpose: OtpPurpose): Promise<IssueOtpResult> {
    // ✅ Throttle ciblé: cumulé tous hôpitaux, par identifiant destinataire
    await this.rateLimiter.checkAndIncrement('otp-target', identifier);

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const hash = await argon2.hash(code);
    const now = Date.now();
    const stored: StoredOtp = {
      hash,
      attempts: 0,
      createdAt: now,
      expiresAt: now + this.TTL_SECONDS * 1000,
      purpose,
    };

    await this.cacheManager.set(
      this.key(identifier, purpose),
      stored,
      this.TTL_SECONDS * 1000,
    );

    this.logger.log(
      `OTP émis (purpose=${purpose}, identifiant masqué)`,
    );

    return { code, expiresAt: new Date(stored.expiresAt) };
  }

  /**
   * Vérifie un OTP. Consomme le code en cas de succès.
   * @throws BadRequestException si invalide/expiré/trop de tentatives
   */
  async verify(
    identifier: string,
    purpose: OtpPurpose,
    code: string,
  ): Promise<void> {
    await this.rateLimiter.checkAndIncrement('otp-verify-target', identifier);

    const key = this.key(identifier, purpose);
    const stored = await this.cacheManager.get<StoredOtp>(key);

    if (!stored) {
      throw new BadRequestException('Code invalide ou expiré');
    }

    if (Date.now() > stored.expiresAt) {
      await this.cacheManager.del(key);
      throw new BadRequestException('Code expiré');
    }

    if (stored.attempts >= this.MAX_ATTEMPTS) {
      await this.cacheManager.del(key);
      throw new BadRequestException('Trop de tentatives. Demandez un nouveau code.');
    }

    const valid = await argon2.verify(stored.hash, code).catch(() => false);

    if (!valid) {
      stored.attempts += 1;
      const remainingMs = Math.max(stored.expiresAt - Date.now(), 1000);
      await this.cacheManager.set(key, stored, remainingMs);
      throw new BadRequestException('Code invalide');
    }

    // Usage unique
    await this.cacheManager.del(key);
  }

  /**
   * Invalide un OTP (ex: après succès d'un autre flux).
   */
  async invalidate(identifier: string, purpose: OtpPurpose): Promise<void> {
    await this.cacheManager.del(this.key(identifier, purpose));
  }
}
