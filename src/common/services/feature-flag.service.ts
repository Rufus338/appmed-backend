/**
 * 📁 src/common/services/feature-flag.service.ts
 *
 * ✅ PHASE 8 — Feature Flag Service (env-driven, sans dépendance externe)
 *
 * Permet un déploiement progressif et sécurisé des fonctionnalités critiques.
 * Les flags sont lus depuis les variables d'environnement au démarrage.
 *
 * FORMAT ENV :
 *   FEATURE_<FLAG_NAME>=true|false|1|0
 *   FEATURE_EXPORT_PDF_ENCRYPTION=true
 *   FEATURE_WEBSOCKET_STRICT_AUTH=true
 *   FEATURE_AUDIT_PHI_READ=true
 *
 * USAGE dans un service :
 *   if (this.featureFlags.isEnabled('EXPORT_PDF_ENCRYPTION')) {
 *     // nouveau comportement
 *   }
 *
 * Pour activer/désactiver à chaud en production : redéployer avec la nouvelle variable d'env.
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

/** Flags connus avec leur valeur par défaut */
const KNOWN_FLAGS: Record<string, boolean> = {
  // Phase 5 — Référentiel exam
  EXAM_REFERENTIAL_ETAG: true,

  // Phase 3 — Audit READ PHI
  AUDIT_PHI_READ: true,

  // Phase 4 — Export security headers
  EXPORT_SECURITY_HEADERS: true,

  // Phase 8 — Circuit breaker pour email
  CIRCUIT_BREAKER_EMAIL: true,

  // Phase 8 — Retry sur envoi d'emails
  RETRY_EMAIL: true,

  // Phase 6 — Slow query subscriber activé
  SLOW_QUERY_SUBSCRIBER: true,

  // Feature expérimentale — chiffrement PDF exports
  EXPORT_PDF_ENCRYPTION: false,

  // Feature expérimentale — anonymisation des exports CSV pour stagiaires
  EXPORT_ANONYMIZE_FOR_TRAINEE: false,

  // Feature expérimentale — strict WS auth (rejette silencieusement)
  WEBSOCKET_STRICT_AUTH: true,
};

@Injectable()
export class FeatureFlagService implements OnModuleInit {
  private readonly logger = new Logger(FeatureFlagService.name);
  private readonly flags = new Map<string, boolean>();

  onModuleInit() {
    for (const [flag, defaultValue] of Object.entries(KNOWN_FLAGS)) {
      const envKey = `FEATURE_${flag}`;
      const envValue = process.env[envKey];
      const resolved =
        envValue !== undefined ? this.parseEnvBool(envValue) : defaultValue;
      this.flags.set(flag, resolved);
    }

    this.logger.log(
      `Feature flags chargés:\n` +
        Array.from(this.flags.entries())
          .map(([k, v]) => `  ${k}: ${v ? '✅ ON' : '❌ OFF'}`)
          .join('\n'),
    );
  }

  /**
   * Retourne true si le flag est activé.
   * Les flags inconnus retournent false par défaut (safe-by-default).
   */
  isEnabled(flag: string): boolean {
    return this.flags.get(flag) ?? false;
  }

  /**
   * Retourne un snapshot de tous les flags (pour l'endpoint /observability/flags).
   */
  getAll(): Record<string, boolean> {
    return Object.fromEntries(this.flags.entries());
  }

  private parseEnvBool(value: string): boolean {
    return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
  }
}
