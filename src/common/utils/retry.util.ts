/**
 * 📁 src/common/utils/retry.util.ts
 *
 * ✅ PHASE 8 — Retry with exponential backoff + jitter
 *
 * Utilitaire générique de retry pour les opérations potentiellement transitoires :
 * - Appels Redis
 * - Envoi d'emails
 * - Appels à des services externes (SMS, R2, IA)
 * - Opérations de queue Bull
 *
 * NE PAS utiliser pour les requêtes SQL principales (TypeORM gère ses propres transactions).
 *
 * USAGE:
 *   const result = await withRetry(() => emailService.send(payload), {
 *     attempts: 3,
 *     baseDelayMs: 500,
 *     label: 'send-invitation-email',
 *   });
 */

import { Logger } from '@nestjs/common';

export interface RetryOptions {
  /** Nombre maximum de tentatives (défaut: 3) */
  attempts?: number;
  /** Délai de base en ms avant premier retry (défaut: 300) */
  baseDelayMs?: number;
  /** Multiplicateur exponentiel (défaut: 2) */
  backoffFactor?: number;
  /** Jitter max en ms pour éviter la tempête de retry (défaut: 200) */
  jitterMs?: number;
  /** Label pour le logging */
  label?: string;
  /** Prédicat — si la fonction retourne true, NE PAS retenter cette erreur */
  isNonRetryable?: (err: unknown) => boolean;
}

const DEFAULT_OPTS: Required<Omit<RetryOptions, 'label' | 'isNonRetryable'>> = {
  attempts: 3,
  baseDelayMs: 300,
  backoffFactor: 2,
  jitterMs: 200,
};

const logger = new Logger('RetryUtil');

/**
 * Exécute `fn` avec retry exponentiel en cas d'erreur.
 * Lance la dernière erreur si toutes les tentatives échouent.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const opts = { ...DEFAULT_OPTS, ...options };
  const label = opts.label ?? 'operation';
  let lastError: unknown;

  for (let attempt = 1; attempt <= opts.attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      // Erreur non-retriable (ex: BadRequestException, ForbiddenException) → relancer immédiatement
      if (opts.isNonRetryable?.(err)) {
        throw err;
      }

      if (attempt < opts.attempts) {
        const delay =
          opts.baseDelayMs * Math.pow(opts.backoffFactor, attempt - 1) +
          Math.random() * opts.jitterMs;

        logger.warn(
          `[retry] "${label}" tentative ${attempt}/${opts.attempts} échouée — retry dans ${Math.round(delay)}ms. ` +
            `Erreur: ${err instanceof Error ? err.message : String(err)}`,
        );

        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        logger.error(
          `[retry] "${label}" a échoué après ${opts.attempts} tentatives. ` +
            `Dernière erreur: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  throw lastError;
}

/**
 * Prédicat standard : ne pas retenter les erreurs HTTP 4xx (erreurs client).
 */
export function isClientError(err: unknown): boolean {
  const status = (err as any)?.status ?? (err as any)?.response?.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500;
}
