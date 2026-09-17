/**
 * Nomenclatures propres aux plaintes / symptômes / signes.
 *
 * ⚠️ Ne jamais confondre ces trois concepts cliniques :
 * - PLAINTE  : ce que le patient rapporte (« fièvre depuis 3 jours ») ;
 * - SYMPTOME : manifestation clinique générale (« fièvre ») ;
 * - SIGNE    : constat objectivé à l'examen (« température 39,2 °C »).
 */
export enum ComplaintNature {
  PLAINTE = 'PLAINTE',
  SYMPTOME = 'SYMPTOME',
  SIGNE = 'SIGNE',
}

export enum ComplaintStatus {
  ACTIVE = 'ACTIVE',
  RESOLVED = 'RESOLVED',
  UNKNOWN = 'UNKNOWN',
}

/** Qualité du mapping vers `catalogue_plainte` (mêmes valeurs que les diagnostics). */
export enum ComplaintMappingStatus {
  MANUAL_SELECTED = 'MANUAL_SELECTED',
  AUTO_EXACT = 'AUTO_EXACT',
  AUTO_FUZZY = 'AUTO_FUZZY',
  UNMAPPED = 'UNMAPPED',
  REVIEWED = 'REVIEWED',
}
