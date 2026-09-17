/**
 * Consentement patient à la réutilisation de ses données pour la recherche.
 *
 * ⚠️ Ce module rend le consentement **techniquement opposable** : sans
 * consentement effectif, le patient est exclu des cohortes de recherche et des
 * exports (si la politique `RESEARCH_REQUIRE_PATIENT_CONSENT` est active).
 */
export enum ResearchConsentStatus {
  /** Consentement recueilli et valide. */
  GRANTED = 'GRANTED',
  /** Refus explicite : le patient ne doit jamais entrer dans une cohorte. */
  REFUSED = 'REFUSED',
  /** Retrait après consentement : équivaut à un refus pour tout nouveau run. */
  WITHDRAWN = 'WITHDRAWN',
  /** Consentement expiré (date de fin dépassée). */
  EXPIRED = 'EXPIRED',
}

export enum ResearchConsentScope {
  /** Réutilisation à des fins de recherche, toutes études confondues. */
  GENERAL_RESEARCH = 'GENERAL_RESEARCH',
  /** Consentement limité à une étude précise. */
  SPECIFIC_STUDY = 'SPECIFIC_STUDY',
}

/** Statuts autorisant l'inclusion dans une cohorte de recherche. */
export const CONSENT_AUTHORIZING_STATUSES: readonly ResearchConsentStatus[] = [
  ResearchConsentStatus.GRANTED,
];
