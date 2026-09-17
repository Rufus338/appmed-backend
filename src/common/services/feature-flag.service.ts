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

  // Clinical Continuity Engine — flags canoniques (blueprint)
  CLINICAL_CONTEXT_ENGINE: false,
  CLINICAL_CONTEXT_READ: false,
  CLINICAL_CONTEXT_SHADOW_WRITE: false,
  CLINICAL_CONTEXT_WAITING_QUEUE_TRIAGE: false,
  CLINICAL_CONTEXT_PROBLEM_LIST: false,
  CLINICAL_CONTEXT_SNAPSHOTS: false,
  CLINICAL_CONTEXT_ALERTS: false,
  CLINICAL_CONTEXT_MOBILE_CACHE: true,
  CLINICAL_CONTEXT_CACHE: true,

  // Clinical Continuity Engine — alias de compatibilité demandés côté implémentation
  clinical_context_enabled: false,
  clinical_shadow_write_enabled: false,
  clinical_context_cache_enabled: true,
  clinical_context_alerts_enabled: false,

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

  // Normalisation diagnostique — écriture structurée (off par défaut au MVP)
  CLINICAL_DIAGNOSIS_ENABLED: false,

  // Normalisation des plaintes/symptômes/signes (off par défaut au MVP)
  CLINICAL_COMPLAINT_ENABLED: false,

  // Palier 2 de performance : lecture des rollups journaliers + crons nocturnes.
  // OFF : le moteur calcule en direct sur les vues. ON : repli automatique si
  // aucun rollup n'existe pour la période.
  ANALYTICS_ROLLUPS_ENABLED: false,

  // Palier 3 : lecture des vues matérialisées (service × mois, récence patients).
  // OFF : ces endpoints sont calculés depuis les vues simples.
  ANALYTICS_MATERIALIZED_VIEWS_ENABLED: false,

  // Palier 4 : exécution des requêtes analytiques sur un réplica en lecture seule
  // (rôle applicatif RLS). OFF : tout passe par la connexion OLTP.
  ANALYTICS_READ_REPLICA_ENABLED: false,

  // 🔒 Recherche : exiger un consentement patient effectif pour inclure un patient
  // dans une cohorte ou un export. OFF : cohorte = tous les patients de l'hôpital.
  RESEARCH_REQUIRE_PATIENT_CONSENT: false,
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
