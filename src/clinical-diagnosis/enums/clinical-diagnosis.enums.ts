/**
 * Nomenclatures propres au module diagnostic.
 *
 * Elles sont volontairement distinctes de `EncounterType` du moteur
 * `clinical-context` : les étendre ne doit jamais pouvoir le casser.
 */

export enum DiagnosisEncounterType {
  CONSULTATION = 'CONSULTATION',
  HOSPITALIZATION = 'HOSPITALIZATION',
  HOSPITALIZATION_FOLLOWUP = 'HOSPITALIZATION_FOLLOWUP',
  EXAMEN = 'EXAMEN',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
}

/** Rôle du diagnostic dans la rencontre. */
export enum DiagnosisRole {
  PRINCIPAL = 'PRINCIPAL',
  ASSOCIE = 'ASSOCIE',
  COMPLICATION = 'COMPLICATION',
}

/** « Est-ce prouvé ? » — orthogonal au statut clinique. */
export enum DiagnosisCertainty {
  SUSPECTED = 'SUSPECTED',
  CONFIRMED = 'CONFIRMED',
  RULED_OUT = 'RULED_OUT',
}

/** « Est-ce encore présent ? » */
export enum DiagnosisClinicalStatus {
  ACTIVE = 'ACTIVE',
  RESOLVED = 'RESOLVED',
  UNKNOWN = 'UNKNOWN',
}

/** Versioning append-only : « est-ce la dernière version ? » */
export enum DiagnosisRecordStatus {
  CURRENT = 'CURRENT',
  SUPERSEDED = 'SUPERSEDED',
  ENTERED_IN_ERROR = 'ENTERED_IN_ERROR',
}

/**
 * Qualité du mapping vers le référentiel.
 * Seules MANUAL_SELECTED, AUTO_EXACT et REVIEWED sont statistiquement
 * exploitables par défaut (voir `isStatisticallyUsable`).
 */
export enum DiagnosisMappingStatus {
  MANUAL_SELECTED = 'MANUAL_SELECTED',
  AUTO_EXACT = 'AUTO_EXACT',
  AUTO_FUZZY = 'AUTO_FUZZY',
  UNMAPPED = 'UNMAPPED',
  REVIEWED = 'REVIEWED',
}

/** Provenance de l'enregistrement. */
export enum DiagnosisSourceType {
  MANUAL = 'MANUAL',
  FORM_TEXT = 'FORM_TEXT',
  BACKFILL = 'BACKFILL',
  AI_SUGGESTED = 'AI_SUGGESTED',
  SYSTEM_DERIVED = 'SYSTEM_DERIVED',
}

export const STATISTICALLY_USABLE_MAPPING_STATUSES: readonly DiagnosisMappingStatus[] =
  [
    DiagnosisMappingStatus.MANUAL_SELECTED,
    DiagnosisMappingStatus.AUTO_EXACT,
    DiagnosisMappingStatus.REVIEWED,
  ];
