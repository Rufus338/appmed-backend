/**
 * 🏥 Enums partagés entre Ordonnance et Pharmacie
 *
 * Utilisé par :
 * - Ordonnance : prescription (MedicamentDto)
 * - Pharmacie : catalogue médicament (Medicament.entity), dispensation
 *
 * Objectif : unifier les vocabulaires cliniques entre prescription et délivrance.
 */

/** Voies d'administration — standard OMS */
export enum VoieAdministration {
  ORALE = 'ORALE',
  INTRAVEINEUSE = 'INTRAVEINEUSE',
  INTRAMUSCULAIRE = 'INTRAMUSCULAIRE',
  SOUS_CUTANEE = 'SOUS_CUTANEE',
  TOPIQUE = 'TOPIQUE',
  CUTANEE = 'CUTANEE',
  RECTALE = 'RECTALE',
  VAGINALE = 'VAGINALE',
  NASALE = 'NASALE',
  OCULAIRE = 'OCULAIRE',
  AURICULAIRE = 'AURICULAIRE',
  INHALATION = 'INHALATION',
  INJECTABLE = 'INJECTABLE', // générique
  AUTRE = 'AUTRE',
}

/** Formes pharmaceutiques — standard ANSM/OMS */
export enum FormePharmaceutique {
  COMPRIME = 'COMPRIME',
  GELULE = 'GELULE',
  SIROP = 'SIROP',
  SUSPENSION = 'SUSPENSION',
  SOLUTION = 'SOLUTION',
  INJECTABLE = 'INJECTABLE',
  POMMADE = 'POMMADE',
  CREME = 'CREME',
  GEL = 'GEL',
  SUPPOSITOIRE = 'SUPPOSITOIRE',
  OVULE = 'OVULE',
  COLLYRE = 'COLLYRE',
  GOUTTES = 'GOUTTES',
  AEROSOL = 'AEROSOL',
  PATCH = 'PATCH',
  AUTRE = 'AUTRE',
}
