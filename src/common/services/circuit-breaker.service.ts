/**
 * 📁 src/common/services/circuit-breaker.service.ts
 *
 * ✅ PHASE 8 — Circuit Breaker léger (sans dépendance externe)
 *
 * Pattern : CLOSED → OPEN (après N échecs) → HALF_OPEN (après cooldown) → CLOSED
 *
 * Protège les dépendances externes contre la cascade d'erreurs :
 * - Service email
 * - Service IA
 * - Cloudflare R2
 * - Redis (via wrapper)
 *
 * USAGE:
 *   const cb = circuitBreakerRegistry.get('email-service');
 *   const result = await cb.execute(() => emailService.send(payload));
 */

import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerOptions {
  /** Nombre d'échecs consécutifs avant ouverture du circuit (défaut: 5) */
  failureThreshold?: number;
  /** Durée d'ouverture du circuit en ms (défaut: 60 000 = 1 min) */
  cooldownMs?: number;
  /** Nombre de succès nécessaires pour refermer le circuit depuis HALF_OPEN (défaut: 2) */
  successThreshold?: number;
}

export class CircuitBreaker {
  private state = CircuitState.CLOSED;
  private failures = 0;
  private successes = 0;
  private openedAt: number | null = null;
  private readonly logger: Logger;

  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly successThreshold: number;

  constructor(
    private readonly name: string,
    options: CircuitBreakerOptions = {},
  ) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownMs = options.cooldownMs ?? 60_000;
    this.successThreshold = options.successThreshold ?? 2;
    this.logger = new Logger(`CircuitBreaker:${name}`);
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.transitionIfNeeded();

    if (this.state === CircuitState.OPEN) {
      this.logger.warn(`Circuit OUVERT pour "${this.name}" — requête rejetée`);
      throw new ServiceUnavailableException(
        `Service "${this.name}" temporairement indisponible. Réessayez dans quelques secondes.`,
      );
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure(err);
      throw err;
    }
  }

  getState(): CircuitState {
    this.transitionIfNeeded();
    return this.state;
  }

  getStats() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      openedAt: this.openedAt,
    };
  }

  private transitionIfNeeded() {
    if (
      this.state === CircuitState.OPEN &&
      this.openedAt !== null &&
      Date.now() - this.openedAt >= this.cooldownMs
    ) {
      this.logger.log(`Circuit "${this.name}" → HALF_OPEN (cooldown expiré)`);
      this.state = CircuitState.HALF_OPEN;
      this.successes = 0;
    }
  }

  private onSuccess() {
    if (this.state === CircuitState.HALF_OPEN) {
      this.successes++;
      if (this.successes >= this.successThreshold) {
        this.logger.log(`Circuit "${this.name}" → CLOSED (rétabli)`);
        this.state = CircuitState.CLOSED;
        this.failures = 0;
        this.openedAt = null;
      }
    } else if (this.state === CircuitState.CLOSED) {
      this.failures = 0; // reset sur succès
    }
  }

  private onFailure(err: unknown) {
    this.failures++;
    this.logger.warn(
      `Circuit "${this.name}" — échec ${this.failures}/${this.failureThreshold}: ` +
        `${err instanceof Error ? err.message : String(err)}`,
    );

    if (this.state === CircuitState.HALF_OPEN) {
      // Échec en HALF_OPEN → re-ouvrir immédiatement
      this.open();
    } else if (
      this.state === CircuitState.CLOSED &&
      this.failures >= this.failureThreshold
    ) {
      this.open();
    }
  }

  private open() {
    this.logger.error(
      `Circuit "${this.name}" → OPEN (${this.failures} échecs consécutifs)`,
    );
    this.state = CircuitState.OPEN;
    this.openedAt = Date.now();
  }
}

/**
 * Registry centralisé des circuit breakers — un par dépendance externe.
 * Injecter `CircuitBreakerRegistry` dans les services qui appellent des dépendances externes.
 */
@Injectable()
export class CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreaker>();

  get(name: string, options?: CircuitBreakerOptions): CircuitBreaker {
    if (!this.breakers.has(name)) {
      this.breakers.set(name, new CircuitBreaker(name, options));
    }
    return this.breakers.get(name)!;
  }

  getAllStats() {
    return Array.from(this.breakers.values()).map((cb) => cb.getStats());
  }
}
