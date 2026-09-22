import {
  Injectable,
  Logger,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { RedisCacheService } from '../cache/redis-cache.service';

/**
 * PrintTokenService
 * ---------------------------------------------------------------
 * Gère des JETONS D'IMPRESSION OPAQUES, à usage temporaire.
 *
 * POURQUOI :
 * - La génération PDF (Puppeteer) ouvre un contexte navigateur vierge
 *   dont le User-Agent / device fingerprint diffèrent de ceux du JWT de
 *   l'utilisateur → le SecureAuthGuard rejette en 401.
 * - Le JWT ne doit JAMAIS transiter dans l'URL (fuite historique/logs).
 *
 * SOLUTION : le backend échange un JWT déjà validé (header Authorization)
 * contre un jeton opaque `pt` (aléatoire) stocké avec un TTL court. Ce
 * jeton opaque :
 *   - est porté dans l'URL de la page /print (PAS le JWT) ;
 *   - est validé par les endpoints d'impression SANS binding/User-Agent
 *     (le jeton est né d'un JWT déjà vérifié côté serveur) ;
 *   - expire après PRINT_TOKEN_TTL_SECONDS (défaut 120 s) et est
 *     invalidé à la première lecture si `singleUse` est true.
 *
 * ⚠️ STOCKAGE :
 * - Si Redis est configuré (REDIS_ENABLED=true, multi-instances), le jeton
 *   est stocké dans le cache partagé → valable sur TOUTES les instances.
 * - Sinon (mono-instance / dev), fallback sur un Map en mémoire.
 *   Ceci corrige le 401 « jeton d'impression invalide » en production
 *   multi-instances (le jeton créé sur une instance n'était pas reconnu
 *   par l'instance qui servait /print/t/...).
 */
@Injectable()
export class PrintTokenService {
  private readonly logger = new Logger(PrintTokenService.name);
  private readonly store = new Map<
    string,
    { userId: number; structureId: string; exp: number }
  >();

  /** Préfixe Redis dédié aux jetons d'impression (isolé du cache applicatif). */
  private readonly redisPrefix = 'print-token:';

  constructor(
    @Optional()
    private readonly redisCacheService?: RedisCacheService,
  ) {}

  private get TTL_SECONDS(): number {
    const sec = Number(process.env.PRINT_TOKEN_TTL_SECONDS || 60);
    return Math.max(30, Math.min(900, sec));
  }

  /**
   * ✅ SÉCURITÉ: usage unique opt-in. Le rendu PDF charge la page une seule
   * fois → activable sans effet de bord. Les endpoints de données passent
   * explicitement `false` et conservent donc leur comportement actuel.
   */
  private get defaultSingleUse(): boolean {
    return process.env.PRINT_TOKEN_SINGLE_USE === 'true';
  }

  /** Crée un jeton opaque lié à une structure + userId. */
  createToken(structureId: string, userId: number): string {
    const token = randomBytes(24).toString('hex'); // 48 chars, imprévisible
    const entry = {
      structureId,
      userId,
      exp: Date.now() + this.TTL_SECONDS * 1000,
    };
    // Stockage partagé Redis si disponible, sinon mémoire locale.
    void this.redisCacheService?.set(
      token,
      entry,
      { ttl: this.TTL_SECONDS, prefix: this.redisPrefix, serialize: true },
    ).catch(() => undefined);
    this.store.set(token, entry);
    this.purgeExpired();
    return token;
  }

  /** Résout un jeton → { structureId, userId }, ou null si invalide/expiré. */
  async resolveToken(
    token?: string,
  ): Promise<{ structureId: string; userId: number } | null> {
    if (!token) return null;

    // 1. Essayer Redis (partagé multi-instances) en priorité.
    if (this.redisCacheService) {
      try {
        const cached = await this.redisCacheService.get<{
          structureId: string;
          userId: number;
          exp: number;
        }>(token, { prefix: this.redisPrefix, serialize: true });
        if (cached) {
          if (Date.now() > cached.exp) {
            await this.redisCacheService
              .del(token, { prefix: this.redisPrefix })
              .catch(() => undefined);
            return null;
          }
          // Garde locale pour la mono-instance / cohérence.
          this.store.set(token, cached);
          return {
            structureId: cached.structureId,
            userId: cached.userId,
          };
        }
      } catch {
        // Redis indisponible → fallback mémoire.
      }
    }

    // 2. Fallback mémoire (mono-instance / dev / Redis off).
    const entry = this.store.get(token);
    if (!entry) return null;
    if (Date.now() > entry.exp) {
      this.store.delete(token);
      return null;
    }
    return { structureId: entry.structureId, userId: entry.userId };
  }

  /** Résout un jeton et le consomme (usage unique) si singleUse. */
  async consumeToken(
    token?: string,
    singleUse = false,
  ): Promise<{ structureId: string; userId: number } | null> {
    const resolved = await this.resolveToken(token);
    if (resolved && singleUse) {
      this.store.delete(token as string);
      await this.redisCacheService
        ?.del(token as string, { prefix: this.redisPrefix })
        .catch(() => undefined);
    }
    return resolved;
  }

  /** Valide et lève une exception si le jeton est invalide. */
  async requireToken(
    token?: string,
    singleUse?: boolean,
  ): Promise<{ structureId: string; userId: number }> {
    const effectiveSingleUse = singleUse ?? this.defaultSingleUse;
    const resolved = await this.consumeToken(token, effectiveSingleUse);
    if (!resolved) {
      throw new UnauthorizedException(
        'Jeton d\'impression invalide ou expiré',
      );
    }
    return resolved;
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [k, v] of this.store.entries()) {
      if (now > v.exp) this.store.delete(k);
    }
  }
}
