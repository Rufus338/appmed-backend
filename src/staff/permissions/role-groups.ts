/**
 * 📋 src/staff/permissions/role-groups.ts
 *
 * Groupes de rôles réutilisables pour le RBAC du système SIH.
 *
 * 🏥 ORGANISATION PAR PÔLES HOSPITALIERS :
 *
 *   PÔLE DIRECTION (niveaux 12-9)
 *     SUPER_ADMIN          → Système / IT (tout)
 *     ADMIN_HOPITAL        → Direction administrative
 *     MEDECIN_DIRECTEUR    → Direction médicale (CMO)
 *
 *   PÔLE MÉDICAL (niveaux 7-2)
 *     MEDECIN_CHEF_SERVICE → Chef de service
 *     MEDECIN_SUPERVISEUR  → Praticien superviseur
 *     MEDECIN_SIMPLE       → Praticien
 *     MEDECIN_STAGIAIRE    → Interne / FFI
 *
 *   PÔLE SOINS INFIRMIERS (niveaux 6-1)
 *     INFIRMIER_CHEF       → Cadre de santé
 *     INFIRMIER_SUPERVISEUR→ IDE coordinateur
 *     INFIRMIER_SIMPLE     → IDE
 *     AIDE_SOIGNANT        → Aide-soignant
 *     INFIRMIER_STAGIAIRE  → Élève infirmier
 *
 *   PÔLE MÉDICO-TECHNIQUE (niveaux 4-3)
 *     PHARMACIEN           → Pharmacien
 *     LABORANTIN           → Biologiste / Technicien supérieur
 *     TECHNICIEN_LABO      → Technicien de laboratoire
 *
 *   PÔLE ADMINISTRATIF (niveaux 3)
 *     SECRETAIRE           → Secrétaire médicale
 *     RECEPTIONNISTE       → Agent d'accueil
 *     CAISSIER             → Caissier
 *     COMPTABLE            → Comptable
 *
 * 📌 RÈGLE :
 * - Utiliser TOUJOURS ces constantes dans les controllers
 * - Ne JAMAIS lister les rôles directement dans @RequiredRoles()
 */

import { StaffRole } from '../entities/membership-role.entity';

// ============================================
// 🏥 PÔLE DIRECTION
// ============================================

/** SUPER_ADMIN uniquement — accès système total */
export const SUPER_ADMIN_ONLY = [StaffRole.SUPER_ADMIN];

/** Pôle Direction complet */
export const DIRECTION_POLE = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

// ============================================
// 🔴 ADMINISTRATEURS
// ============================================

/**
 * Super-admin + administrateur hôpital.
 * Droits complets : staff, structure, permissions.
 * ADMIN_HOPITAL = purement administratif (pas d'accès clinique).
 */
export const ADMIN_ONLY_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

/**
 * Rôles administratifs (sans accès clinique).
 */
export const ADMINISTRATIVE_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.SECRETAIRE,
  StaffRole.RECEPTIONNISTE,
  StaffRole.CAISSIER,
  StaffRole.COMPTABLE,
];

// ============================================
// 🔵 DIRECTION MÉDICALE
// ============================================

/**
 * Direction médicale : administrateur + médecin directeur.
 * Droits d'approbation des traitements, stats complètes, gestion staff.
 */
export const MEDICAL_DIRECTION_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
];

// ============================================
// 🟢 MÉDECINS (tous niveaux)
// ============================================

/**
 * Tous les médecins (direction, chef de service, superviseur, simple, stagiaires).
 * Utilisé pour les droits génériques de prescription/diagnostic.
 */
export const ALL_MEDICAL_ROLES = [
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,
  StaffRole.MEDECIN_STAGIAIRE,
];

/**
 * Médecins seniors (sans stagiaires).
 * Utilisé pour création/modification de prescriptions, validation.
 */
export const SENIOR_MEDICAL_ROLES = [
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,
];

/**
 * Médecins responsables (chef de service et direction).
 * Utilisé pour approbation, supervision, gestion d'équipe.
 */
export const MEDICAL_SUPERVISORY_ROLES = [
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
];

/**
 * Médecins simples et stagiaires.
 * Utilisé pour créer/modifier du contenu, avec superviseur requis.
 */
export const JUNIOR_MEDICAL_ROLES = [
  StaffRole.MEDECIN_SIMPLE,
  StaffRole.MEDECIN_STAGIAIRE,
];

// ============================================
// 🟡 INFIRMIERS (tous niveaux)
// ============================================

/**
 * Tous les infirmiers (chef, superviseur, simple, stagiaires).
 * Utilisé pour droits de soins génériques.
 */
export const ALL_NURSING_ROLES = [
  StaffRole.INFIRMIER_CHEF,
  StaffRole.SUPER_ADMIN,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,
  StaffRole.INFIRMIER_STAGIAIRE,
];

/**
 * Infirmiers seniors (sans stagiaires).
 * Utilisé pour validation, documentation de soins.
 */
export const SENIOR_NURSING_ROLES = [
  StaffRole.INFIRMIER_CHEF,
  StaffRole.SUPER_ADMIN,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,
];

/**
 * Infirmiers responsables (chef, superviseur).
 * Utilisé pour coordination, validation, gestion d'équipe.
 */
export const NURSING_SUPERVISORY_ROLES = [
  StaffRole.INFIRMIER_CHEF,
  StaffRole.SUPER_ADMIN,
  StaffRole.INFIRMIER_SUPERVISEUR,
];

/**
 * Infirmiers simples et stagiaires.
 * Utilisé pour exécution de soins avec supervision.
 */
export const JUNIOR_NURSING_ROLES = [
  StaffRole.INFIRMIER_SIMPLE,
  StaffRole.INFIRMIER_STAGIAIRE,
];

// ============================================
// 🟣 PHARMACIENS & LABO
// ============================================

/**
 * Pharmaciens (gestion des médicaments, dispensation, validation).
 */
export const PHARMACY_ROLES = [
  StaffRole.PHARMACIEN,
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.SUPER_ADMIN,
];

/**
 * Laborantins (traitement des échantillons, rapports, validation).
 */
export const LAB_ROLES = [
  StaffRole.LABORANTIN,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.SUPER_ADMIN,
];

/**
 * Techniciens de labo (exécution, saisie, sans validation).
 */
export const LAB_TECH_ROLES = [StaffRole.TECHNICIEN_LABO];

/**
 * Tout le personnel de laboratoire.
 */
export const ALL_LAB_ROLES = [
  StaffRole.LABORANTIN,
  StaffRole.SUPER_ADMIN,
  StaffRole.TECHNICIEN_LABO,
  StaffRole.TECHNICIEN_IMAGERIE,
];

/**
 * Personnel d'imagerie.
 */
export const IMAGING_ROLES = [
  StaffRole.TECHNICIEN_IMAGERIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.SUPER_ADMIN,
];

// ============================================
// 🧭 GESTIONNAIRES DE PÔLE (Gouvernance catalogues/prix)
// ============================================

/** Administrateurs de pôle (non cliniques) : gèrent catalogue + tarifs de leur périmètre. */
export const POLE_ADMIN_ROLES = [
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
];

/** Gestion du catalogue & des prix pharmacie. */
export const PHARMACY_CATALOG_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.ADMIN_PHARMACIE,
];

/** Gestion du catalogue & tarifs examens (labo + imagerie). */
export const EXAM_CATALOG_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.ADMIN_LABO_IMAGERIE,
];

/** Gestion du catalogue & tarifs des actes chirurgicaux. */
export const SURGERY_CATALOG_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
];

/**
 * ✅ Visibilité des prix (masquage de champs).
 * Un rôle absent de cette liste reçoit des DTO sans prix d'achat/vente/marge.
 */
export const PRICE_VIEW_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.COMPTABLE,
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  StaffRole.CAISSIER, // montants transactionnels uniquement
];

/** Rôles habilités à fixer des prix/tarifs (tous domaines). */
export const PRICE_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  StaffRole.COMPTABLE,
];

/**
 * 🎯 Finances GLOBALES (revenus, frais, marges, statistiques globales).
 * STRICT : direction + comptable uniquement.
 */
export const GLOBAL_FINANCE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.MEDECIN_DIRECTEUR,
];

/** Export financier global. */
export const GLOBAL_FINANCE_EXPORT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
];

/** Finances du périmètre Pharmacie. */
export const PHARMACY_FINANCE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.ADMIN_PHARMACIE,
];

/** Finances du périmètre Labo + Imagerie. */
export const LAB_IMAGING_FINANCE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.ADMIN_LABO_IMAGERIE,
];

/** Finances du périmètre Actes chirurgicaux / Bloc. */
export const SURGERY_FINANCE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
];


/**
 * Pharmaciens + Laborantins.
 * Utilisé pour lecture de données médicales.
 */
export const PHARMACY_AND_LAB_ROLES = [
  StaffRole.PHARMACIEN,
  StaffRole.SUPER_ADMIN,
];

// ============================================
// 🟠 SECRÉTAIRES & SUPPORT
// ============================================

/**
 * Secrétaires (gestion administrative, rendez-vous, données patients).
 */
export const SECRETARY_ROLES = [StaffRole.SECRETAIRE,StaffRole.SUPER_ADMIN,];

// ============================================
// 📖 LECTURES CLINIQUES (MULTI-RÔLES)
// ============================================

/**
 * Tous les rôles avec accès aux données patients (lecture).
 * Pour endpoints GET de patients, consultations, ordonnances, examens.
 * ✅ Inclut : médecins, infirmiers, pharmaciens, labo, secrétaires, admin.
 */
export const CLINICAL_READ_ROLES = [
  // Admin & direction
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,
  StaffRole.MEDECIN_STAGIAIRE,

  // Infirmiers
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,
  StaffRole.INFIRMIER_STAGIAIRE,

  // Supports
  StaffRole.PHARMACIEN,
  StaffRole.LABORANTIN,
  StaffRole.TECHNICIEN_LABO,
  StaffRole.SECRETAIRE,
  StaffRole.RECEPTIONNISTE,
  StaffRole.CAISSIER,
  StaffRole.COMPTABLE,

  // Soins
  StaffRole.AIDE_SOIGNANT,
];

// ============================================
// ✍️ ÉCRITURES CLINIQUES (CRÉATION/MODIFICATION)
// ============================================

/**
 * Rôles autorisés à CRÉER des données cliniques (consultations, ordonnances, examens).
 * ✅ Inclut : médecins seniors, infirmiers seniors, pharmaciens, admin.
 * ❌ Exclut : stagiaires, secrétaires.
 */
export const CLINICAL_WRITE_ROLES = [
  // Direction (Médecin uniquement)
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors (pour documentation de soins)
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Pharmaciens (ordonnances, stock)
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à MODIFIER des données cliniques existantes.
 * ✅ Généralement : créateur + superviseurs.
 * ❌ Exclut : stagiaires, secrétaires.
 */
export const CLINICAL_UPDATE_ROLES = [
  // Direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à SUPPRIMER des données cliniques (destruction logique).
 * ✅ Réservé à : admin, direction médicale.
 * ❌ Strictement contrôlé.
 */
export const CLINICAL_DELETE_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
];

// ============================================
// 🏥 GESTION PATIENTS
// ============================================

/**
 * Rôles autorisés à CRÉER un patient.
 * ✅ Inclut : médecins, infirmiers seniors, secrétaires, admin.
 */
export const PATIENT_CREATE_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à LIRE les patients.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const PATIENT_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER les données patients.
 * ✅ Inclut : médecins, infirmiers seniors, secrétaires, admin.
 */
export const PATIENT_UPDATE_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à ARCHIVER des patients.
 * ✅ Réservé à : admin, direction médicale.
 */
export const PATIENT_DELETE_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
];

/**
 * Rôles autorisés à TRANSFÉRER des patients.
 * ✅ Inclut : médecins et infirmiers seniors, admin.
 */
export const PATIENT_TRANSFER_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
];

// ============================================
// 📋 CONSULTATIONS & ORDONNANCES
// ============================================

// ⚠️ Set : SENIOR_MEDICAL_ROLES et SENIOR_NURSING_ROLES contiennent tous deux
// SUPER_ADMIN — on déduplique pour garder des groupes propres (test d'hygiène).
export const CONSULTATION_CREATE_ROLES = Array.from(
  new Set([...SENIOR_MEDICAL_ROLES, ...SENIOR_NURSING_ROLES]),
);

/**
 * Rôles autorisés à LIRE les consultations.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const CONSULTATION_READ_ROLES = CLINICAL_READ_ROLES;

export const CONSULTATION_UPDATE_ROLES = Array.from(
  new Set([...SENIOR_MEDICAL_ROLES, ...SENIOR_NURSING_ROLES]),
);

/**
 * Rôles autorisés à VALIDER une consultation.
 * ✅ Réservé à : médecins seniors (créateur ou superviseur).
 */
export const CONSULTATION_VALIDATE_ROLES = SENIOR_MEDICAL_ROLES;

/**
 * Rôles autorisés à SUPPRIMER une consultation.
 * ✅ Réservé à : admin, direction médicale.
 */
export const CONSULTATION_DELETE_ROLES = CLINICAL_DELETE_ROLES;

/**
 * Rôles autorisés à CRÉER une ordonnance.
 * ✅ Inclut : médecins seniors, infirmiers seniors, pharmaciens.
 */
export const PRESCRIPTION_CREATE_ROLES = [
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à LIRE les ordonnances.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const PRESCRIPTION_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER une ordonnance.
 * ✅ Inclut : médecins seniors, infirmiers seniors, pharmaciens.
 */
export const PRESCRIPTION_UPDATE_ROLES = PRESCRIPTION_CREATE_ROLES;

/**
 * Rôles autorisés à SUPPRIMER une ordonnance.
 * ✅ Réservé à : médecin directeur uniquement.
 */
export const PRESCRIPTION_DELETE_ROLES = CLINICAL_DELETE_ROLES;

// ============================================
// 📋 CATALOGUE DES PLAINTES / SYMPTÔMES
// ============================================

/**
 * Consultation du catalogue des plaintes (aide à la saisie clinique).
 * ✅ Tous les rôles cliniques (médecins, infirmiers, etc.).
 */
export const COMPLAINT_CATALOG_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Création / modification du catalogue des plaintes d'une structure.
 * ❌ Distinct de la lecture : consulter ne donne pas le droit de modifier.
 */
export const COMPLAINT_CATALOG_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.INFIRMIER_CHEF,
];

/** Désactivation d'une entrée de catalogue. Réservé à la direction/admin. */
export const COMPLAINT_CATALOG_DELETE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

// ============================================
// 💊 PROTOCOLES THÉRAPEUTIQUES
// ============================================

/**
 * Consultation des protocoles thérapeutiques.
 * ✅ Tous les rôles cliniques.
 */
export const TREATMENT_PROTOCOL_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Création / modification d'un protocole.
 * ❌ Un lecteur n'est pas automatiquement gestionnaire.
 */
export const TREATMENT_PROTOCOL_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.ADMIN_PHARMACIE,
];

/** Désactivation / suppression logique d'un protocole. */
export const TREATMENT_PROTOCOL_DELETE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

/**
 * Application d'un protocole à une ordonnance (préremplissage).
 * ✅ Strictement aligné sur le droit de prescrire existant.
 */
export const TREATMENT_PROTOCOL_APPLY_ROLES = PRESCRIPTION_CREATE_ROLES;

// ============================================
// 🔬 EXAMENS & ACTES
// ============================================

/**
 * Rôles autorisés à CRÉER un examen.
 * ✅ Inclut : médecins, infirmiers seniors.
 */
export const EXAM_CREATE_ROLES = [
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,
];

/**
 * Rôles autorisés à LIRE les examens.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const EXAM_READ_ROLES = CLINICAL_READ_ROLES.filter(
  (role) => role !== StaffRole.PHARMACIEN,
);

/**
 * Rôles autorisés à MODIFIER un examen.
 * ✅ Inclut : médecins, infirmiers seniors, labo.
 */
export const EXAM_UPDATE_ROLES = [
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Labo
  StaffRole.LABORANTIN,
  StaffRole.TECHNICIEN_LABO,
  // ✅ Imagerie
  StaffRole.TECHNICIEN_IMAGERIE,
  // ✅ Gestionnaire de pôle (résultats + paramétrage non tarifaire)
  StaffRole.ADMIN_LABO_IMAGERIE,
];

/**
 * Rôles autorisés à SUPPRIMER un examen.
 * ✅ Inclut : médecins (tous niveaux), infirmiers seniors, admin.
 * ❌ Exclut : stagiaires, support, secrétaires.
 */
export const EXAM_DELETE_ROLES = CLINICAL_DELETE_ROLES;

// ============================================
// 🏥 HOSPITALISATION & SUIVI
// ============================================

/**
 * Rôles autorisés à CRÉER une hospitalisation.
 * ✅ Inclut : médecins, admin.
 */
export const HOSPITALIZATION_CREATE_ROLES = [
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,
];

/**
 * Rôles autorisés à LIRE les hospitalisations.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const HOSPITALIZATION_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER une hospitalisation.
 * ✅ Inclut : médecins, infirmiers seniors, admin.
 */
export const HOSPITALIZATION_UPDATE_ROLES = [
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,
];

/**
 * Rôles autorisés à SUPPRIMER une hospitalisation.
 * ✅ Réservé à : admin, direction.
 */
export const HOSPITALIZATION_DELETE_ROLES = CLINICAL_DELETE_ROLES;

// ============================================
// 💊 PHARMACIE & STOCK
// ============================================

/**
 * Rôles autorisés à CRÉER un médicament.
 * ✅ Inclut : pharmaciens, infirmiers seniors, admin.
 */
export const MEDICATION_CREATE_ROLES = [
  // Super Admin
  StaffRole.SUPER_ADMIN,
  // Admin
  StaffRole.ADMIN_HOPITAL,

  // Direction
  StaffRole.MEDECIN_DIRECTEUR,

  // ✅ Gestionnaire pharmacie (catalogue + prix)
  StaffRole.ADMIN_PHARMACIE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à LIRE les médicaments.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const MEDICATION_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER un médicament.
 * ✅ Inclut : pharmaciens, admin, direction.
 */
export const MEDICATION_UPDATE_ROLES = [
  // Super Admin
  StaffRole.SUPER_ADMIN,
  // Admin
  StaffRole.ADMIN_HOPITAL,

  // Direction
  StaffRole.MEDECIN_DIRECTEUR,

  // ✅ Gestionnaire pharmacie (prix/catalogue)
  StaffRole.ADMIN_PHARMACIE,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à SUPPRIMER un médicament.
 * ✅ Réservé à : admin uniquement.
 */
export const MEDICATION_DELETE_ROLES = SUPER_ADMIN_ONLY;

/**
 * Rôles autorisés à GÉRER les stocks.
 * ✅ Inclut : pharmaciens, secrétaires, admin.
 */
export const STOCK_MANAGEMENT_ROLES = [
  // Super Admin
  StaffRole.SUPER_ADMIN,
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,

  // ✅ Gestionnaire pharmacie
  StaffRole.ADMIN_PHARMACIE,

  // Pharmaciens
  StaffRole.PHARMACIEN,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

// ============================================
// 💊 DISPENSATIONS (DISTRIBUTION DE MÉDICAMENTS)
// ============================================

/**
 * Rôles autorisés à CRÉER une dispensation.
 * ✅ Inclut : médecins, infirmiers, pharmaciens, admin.
 */
export const DISPENSATION_CREATE_ROLES = [
  // Super Admin
  StaffRole.SUPER_ADMIN,
  // Direction
  StaffRole.MEDECIN_DIRECTEUR,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à EFFECTUER une dispensation (dispenser).
 * ✅ Inclut : infirmiers, pharmaciens, admin.
 */
export const DISPENSATION_DISPENSE_ROLES = [
  // Super Admin
  StaffRole.SUPER_ADMIN,
  // Infirmiers
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Pharmaciens
  StaffRole.PHARMACIEN,
];

/**
 * Rôles autorisés à LIRE les dispensations.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const DISPENSATION_READ_ROLES = CLINICAL_READ_ROLES;

// ============================================
// 💳 FINANCES & FACTURATION
// ============================================

/**
 * Rôles autorisés à CRÉER une facture / encaisser un paiement.
 * ✅ Inclut : caissiers, secrétaires, comptables, pharmaciens, admin.
 */
export const BILLING_CREATE_ROLES = [
  // Admin & Direction
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,

  // Caisse (agent de caisse, chef de caisse)
  StaffRole.CAISSIER,

  // Comptabilité
  StaffRole.COMPTABLE,

  // ✅ Gestionnaires de pôle (facturation de leur périmètre)
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,

  // Accueil & Secrétariat
  StaffRole.RECEPTIONNISTE,
  StaffRole.SECRETAIRE,
  // ❌ PHARMACIEN retiré : pas de facturation (règle métier)
];

/**
 * Rôles autorisés à LIRE les données financières.
 * ✅ Inclut : tous les rôles financiers + direction médicale.
 */
export const BILLING_READ_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.COMPTABLE,
  StaffRole.CAISSIER,
  // ✅ Gestionnaires de pôle (factures de leur périmètre)
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  StaffRole.RECEPTIONNISTE,
  StaffRole.SECRETAIRE,
  // ❌ PHARMACIEN retiré : aucune visibilité financière
];

/**
 * Rôles autorisés à MODIFIER une facture (brouillon uniquement).
 * ✅ Inclut : createurs + comptables + admin.
 */
export const BILLING_UPDATE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.CAISSIER,
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  StaffRole.RECEPTIONNISTE,
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à VALIDER une facture / approuver une remise.
 * ✅ Inclut : admin, chef de caisse, responsable financier (COMPTABLE).
 */
export const BILLING_VALIDATE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.CAISSIER,
  // ✅ Gestionnaires de pôle : validation des factures de leur périmètre
  StaffRole.ADMIN_PHARMACIE,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
];

/**
 * Rôles autorisés à ACCORDER une remise (réduction financière).
 *
 * ✅ Règle métier stricte : seuls la direction et la comptabilité peuvent
 * accorder une remise. Toute remise est tracée (auteur + date) et agrégée
 * dans le rapport global de comptabilité.
 *
 * ❌ Exclus volontairement : CAISSIER, secrétaires, gestionnaires de pôle.
 */
export const BILLING_DISCOUNT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.COMPTABLE,
];

/**
 * Rôles autorisés à SUPPRIMER une facture.
 * ✅ Réservé à : super admin uniquement (sécurité financière).
 */
export const BILLING_DELETE_ROLES = SUPER_ADMIN_ONLY;

/**
 * Rôles autorisés à effectuer un remboursement.
 * ✅ Réservé à : admin et responsable financier.
 */
export const BILLING_REFUND_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
];

/**
 * Rôles autorisés à gérer les cautions.
 * ✅ Inclut : caissiers, comptables, admin.
 */
export const BILLING_CAUTION_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.CAISSIER,
];

/**
 * Rôles autorisés à consulter les rapports financiers.
 * ✅ Inclut : admin, comptable, médecin directeur.
 */
export const BILLING_REPORT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
  StaffRole.MEDECIN_DIRECTEUR,
];

/**
 * Rôles autorisés à exporter les données financières.
 * ✅ Inclut : admin, comptable.
 */
export const BILLING_EXPORT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.COMPTABLE,
];

// ============================================
// 📰 ABONNEMENTS (SUBSCRIPTIONS)
// ============================================

/**
 * Rôles autorisés à LIRE les abonnements.
 * ✅ Inclut : admin, direction, secrétaires.
 */
export const SUBSCRIPTION_READ_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  // Secrétaires
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à GÉRER les abonnements.
 * ✅ Inclut : admin uniquement.
 */
export const SUBSCRIPTION_MANAGE_ROLES = [StaffRole.ADMIN_HOPITAL];

// ============================================
// 📅 PLANIFICATION (SCHEDULES)
// ============================================

/**
 * Rôles autorisés à CRÉER un programme.
 * ✅ Inclut : admin, médecin directeur, médecin chef de service, infirmier chef.
 */
export const SCHEDULE_CREATE_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.INFIRMIER_CHEF,
];

/**
 * Rôles autorisés à LIRE les programmes.
 * ✅ Inclut : médecins, infirmiers, secrétaires, admin.
 */
export const SCHEDULE_READ_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à MODIFIER un programme.
 * ✅ Inclut : admin, médecin directeur, médecin chef de service, infirmier chef.
 */
export const SCHEDULE_UPDATE_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.INFIRMIER_CHEF,
];

/**
 * Rôles autorisés à SUPPRIMER un programme.
 * ✅ Réservé à : admin uniquement.
 */
export const SCHEDULE_DELETE_ROLES = SUPER_ADMIN_ONLY;

// ============================================
// 🔔 NOTIFICATIONS & QUEUE
// ============================================

/**
 * Rôles autorisés à LIRE les notifications.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const NOTIFICATION_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à GÉRER la file d'attente.
 * ✅ Inclut : médecins, infirmiers, secrétaires, admin.
 */
export const QUEUE_MANAGEMENT_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.INFIRMIER_SIMPLE,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

// ============================================
// 🛡️ SÉCURITÉ & AUDIT
// ============================================

/**
 * Rôles autorisés à CONSULTER l'audit.
 * ✅ Réservé à : admin & médecin directeur.
 */
export const AUDIT_READ_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
];

/**
 * Rôles autorisés à CONSULTER l'observabilité (métriques, logs).
 * ✅ Réservé à : admin & médecin directeur.
 */
export const OBSERVABILITY_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  // ✅ L'informaticien est le propriétaire de l'observabilité technique
  StaffRole.INFORMATICIEN,
];

// ============================================
// 🖥️ INFORMATIQUE & SUPPORT (RBAC v2)
// ============================================

/**
 * ✅ Gestion IT (observabilité, sessions, intégrations, feature flags).
 */
export const IT_MANAGEMENT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.INFORMATICIEN,
];

/**
 * ✅ Audit TECHNIQUE (logs rédigés : pas de PHI, pas de montants).
 * Distinct de `AUDIT_READ_ROLES` (audit métier complet).
 */
export const AUDIT_TECHNICAL_READ_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.INFORMATICIEN,
];

/**
 * ✅ Provisioning du personnel par l'IT (rôles de l'allowlist uniquement).
 */
export const STAFF_PROVISION_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.INFORMATICIEN,
];

/**
 * 🔒 Allowlist stricte des rôles que l'INFORMATICIEN peut attribuer.
 * Aucun rôle clinique prescripteur, aucun rôle financier, aucune direction.
 */
export const IT_PROVISION_ALLOWED_ROLES = [
  StaffRole.SECRETAIRE,
  StaffRole.RECEPTIONNISTE,
  StaffRole.CAISSIER,
  StaffRole.TECHNICIEN_LABO,
  StaffRole.TECHNICIEN_IMAGERIE,
  StaffRole.AIDE_SOIGNANT,
  StaffRole.MEDECIN_STAGIAIRE,
  StaffRole.INFIRMIER_STAGIAIRE,
];

/**
 * ✅ Developer / intégrations (clés API, webhooks, applications).
 */
export const DEVELOPER_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.INFORMATICIEN,
];

/**
 * ✅ Approbateurs d'un changement de rôle soumis au préavis.
 */
export const ROLE_CHANGE_APPROVER_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.ADMIN_HOPITAL,
];

// ============================================
// 🔐 AUTORITÉ DE RÉVOCATION (RBAC v2)
// ============================================

/** Niveau maximal détenu par un ensemble de rôles. */
export function getActorMaxLevel(actorRoles: StaffRole[]): number {
  return actorRoles.reduce(
    (max, role) => Math.max(max, ROLE_PRIVILEGE_LEVEL[role] ?? 0),
    0,
  );
}

/**
 * Peut-on révoquer `targetRole` ?
 *
 * Règles :
 * - SUPER_ADMIN ne peut être révoqué par personne.
 * - Un acteur ne peut révoquer QUE des rôles strictement inférieurs au sien.
 * - SUPER_ADMIN peut tout révoquer (sauf SUPER_ADMIN).
 *
 * NB : la continuité (dernier directeur/admin d'une structure) et
 * l'auto-révocation sont vérifiées côté service (accès base).
 */
export function canRevokeRole(
  actorRoles: StaffRole[],
  targetRole: StaffRole,
): { allowed: boolean; reason?: string } {
  if (targetRole === StaffRole.SUPER_ADMIN) {
    return {
      allowed: false,
      reason: 'Le rôle SUPER_ADMIN ne peut jamais être révoqué',
    };
  }

  if (actorRoles.includes(StaffRole.SUPER_ADMIN)) {
    return { allowed: true };
  }

  const actorMax = getActorMaxLevel(actorRoles);
  const targetLevel = ROLE_PRIVILEGE_LEVEL[targetRole] ?? 0;

  if (actorMax <= targetLevel) {
    return {
      allowed: false,
      reason: `Votre niveau (${actorMax}) est insuffisant pour révoquer le rôle ${targetRole} (niveau ${targetLevel}). Seul un rôle supérieur peut le faire.`,
    };
  }

  return { allowed: true };
}

/** Valeur du préavis (jours) selon la sensibilité du changement. */
export const ROLE_CHANGE_DELAY_DAYS = {
  /** Promotion / montée en privilège : préavis long */
  PRIVILEGE_INCREASE: 4,
  /** Rétrogradation / révocation : préavis standard */
  REVOKE_OR_DEMOTE: 3,
  /** Onboarding (aucun rôle courant) : immédiat */
  ONBOARDING: 0,
  /** Sécurité (compromission/départ) : immédiat, tracé */
  SECURITY: 0,
} as const;

/**
 * Rôles autorisés à GÉRER les staff.
 * ✅ Réservé à : admin, direction.
 */
export const STAFF_MANAGEMENT_ROLES = ADMIN_ONLY_ROLES;

/**
 * Rôles autorisés à GÉRER les permissions & rôles.
 * ✅ Réservé à : admin uniquement (ultra-sensible).
 */
export const PERMISSION_MANAGEMENT_ROLES = SUPER_ADMIN_ONLY;

// ============================================
// 📊 TABLEAUX DE BORD & STATS
// ============================================

/**
 * Rôles autorisés à CONSULTER le dashboard admin.
 * ✅ Réservé à : direction & admin.
 */
export const DASHBOARD_ADMIN_ROLES = ADMIN_ONLY_ROLES;

/**
 * Rôles autorisés à CONSULTER le dashboard standard.
 * ✅ Inclut : tous les rôles cliniques + secrétaires.
 */
export const DASHBOARD_READ_ROLES = [
  ...CLINICAL_READ_ROLES,
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à CONSULTER les statistiques globales.
 * ✅ STRICT : direction + comptable (revenus, frais, marges).
 */
export const STATS_GLOBAL_ROLES = GLOBAL_FINANCE_ROLES;

/**
 * Rôles autorisés à CONSULTER les statistiques par département.
 * ✅ Direction médicale + chefs de service (sur leur département).
 */
export const STATS_DEPARTMENT_ROLES = MEDICAL_DIRECTION_ROLES;

// ============================================
// 📅 RENDEZ-VOUS (APPOINTMENTS)
// ============================================

/**
 * Rôles autorisés à CRÉER un rendez-vous.
 * ✅ Inclut : médecins, infirmiers, secrétaires, admin.
 */
export const APPOINTMENT_CREATE_ROLES = [
  ...CLINICAL_WRITE_ROLES,
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à LIRE les rendez-vous.
 * ✅ Inclut : tous les rôles cliniques + secrétaires.
 */
export const APPOINTMENT_READ_ROLES = [
  ...CLINICAL_READ_ROLES,
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à MODIFIER un rendez-vous.
 * ✅ Inclut : médecins, infirmiers, secrétaires, admin.
 */
export const APPOINTMENT_UPDATE_ROLES = APPOINTMENT_CREATE_ROLES;

/**
 * Rôles autorisés à SUPPRIMER un rendez-vous.
 * ✅ Réservé à : admin, direction, secrétaires.
 */
export const APPOINTMENT_DELETE_ROLES = [
  ...ADMIN_ONLY_ROLES,
  StaffRole.SECRETAIRE,
];

// ============================================
// 🔒 HIÉRARCHIE D'INVITATION (ANTI-PRIVILEGE ESCALATION)
// ============================================

/**
 * Niveaux de privilège pour la hiérarchie d'invitation.
 * Un invitant ne peut inviter que des rôles de niveau STRICTEMENT INFÉRIEUR au sien.
 *
 * ⚠️ RÈGLE DE SÉCURITÉ :
 * - ADMIN_HOPITAL (10) peut inviter tout le monde
 * - MEDECIN_DIRECTEUR (9) peut inviter tout le monde sauf ADMIN_HOPITAL
 * - MEDECIN_CHEF_SERVICE (7) peut inviter jusqu'au niveau 6 (infirmiers seniors et stagiaires)
 * - etc.
 *
 * ❌ INTERDIT : Un rôle ne peut PAS s'auto-octroyer des rôles de niveau >= son propre niveau.
 */
export const ROLE_PRIVILEGE_LEVEL: Record<StaffRole, number> = {
  [StaffRole.SUPER_ADMIN]: 12,
  // ✅ Le Médecin Directeur est le chef de l'administrateur (RBAC v2)
  [StaffRole.MEDECIN_DIRECTEUR]: 11,
  [StaffRole.ADMIN_HOPITAL]: 10,
  [StaffRole.ADMIN_PHARMACIE]: 8,
  [StaffRole.ADMIN_LABO_IMAGERIE]: 8,
  [StaffRole.ADMIN_ACTES_CHIRURGICAUX]: 8,
  [StaffRole.MEDECIN_CHEF_SERVICE]: 7,
  [StaffRole.MEDECIN_SUPERVISEUR]: 6,
  [StaffRole.INFIRMIER_CHEF]: 6,
  [StaffRole.MEDECIN_SIMPLE]: 5,
  [StaffRole.INFIRMIER_SUPERVISEUR]: 5,
  [StaffRole.INFIRMIER_SIMPLE]: 4,
  [StaffRole.PHARMACIEN]: 4,
  [StaffRole.LABORANTIN]: 4,
  // ✅ Informatique / support : niveau bas (provisioning borné)
  [StaffRole.INFORMATICIEN]: 4,
  [StaffRole.TECHNICIEN_LABO]: 3,
  [StaffRole.TECHNICIEN_IMAGERIE]: 3,
  [StaffRole.SECRETAIRE]: 3,
  [StaffRole.RECEPTIONNISTE]: 3,
  [StaffRole.CAISSIER]: 3,
  [StaffRole.COMPTABLE]: 3,
  [StaffRole.AIDE_SOIGNANT]: 2,
  [StaffRole.MEDECIN_STAGIAIRE]: 2,
  [StaffRole.INFIRMIER_STAGIAIRE]: 1,
};

/**
 * Retourne le niveau de privilège maximal parmi une liste de rôles.
 */
export function getMaxPrivilegeLevel(roles: StaffRole[]): number {
  if (!roles.length) return 0;
  return Math.max(...roles.map((r) => ROLE_PRIVILEGE_LEVEL[r] ?? 0));
}

/**
 * Vérifie qu'un invitant ayant `inviterRoles` peut légitimement inviter les `targetRoles`.
 * Retourne true si tous les rôles cibles sont strictement inférieurs au niveau maximal de l'invitant.
 *
 * @throws {ForbiddenException} si un des rôles cibles dépasse le niveau de l'invitant.
 */
export function canInviteRoles(
  inviterRoles: StaffRole[],
  targetRoles: StaffRole[],
): { allowed: boolean; forbiddenRole?: StaffRole } {
  const inviterLevel = getMaxPrivilegeLevel(inviterRoles);
  for (const role of targetRoles) {
    const roleLevel = ROLE_PRIVILEGE_LEVEL[role] ?? 0;
    if (roleLevel >= inviterLevel) {
      return { allowed: false, forbiddenRole: role };
    }
  }
  return { allowed: true };
}

// ============================================
// 🏥 SUIVI D'HOSPITALISATION (FOLLOW-UP)
// ============================================

/**
 * Rôles autorisés à CRÉER un suivi.
 * ✅ Inclut : médecins, infirmiers.
 */
export const FOLLOWUP_CREATE_ROLES = CLINICAL_WRITE_ROLES;

/**
 * Rôles autorisés à LIRE les suivis.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const FOLLOWUP_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER un suivi.
 * ✅ Inclut : médecins, infirmiers.
 */
export const FOLLOWUP_UPDATE_ROLES = CLINICAL_WRITE_ROLES;

// ============================================
// 📂 DOSSIER MÉDICAL
// ============================================

/**
 * Rôles autorisés à CONSULTER le dossier médical complet.
 * ✅ Inclut : médecins, infirmiers, admin.
 */
export const DOSSIER_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER le dossier médical.
 * ✅ Inclut : médecins, infirmiers.
 */
export const DOSSIER_WRITE_ROLES = CLINICAL_WRITE_ROLES;

// ============================================
// 🏢 DÉPARTEMENTS
// ============================================

/**
 * Rôles autorisés à GÉRER les départements.
 * ✅ Réservé à : admin uniquement.
 */
export const DEPARTMENT_MANAGE_ROLES = SUPER_ADMIN_ONLY;

/**
 * Rôles autorisés à LIRE les départements.
 * ✅ Inclut : tous les rôles.
 */
export const DEPARTMENT_READ_ROLES = CLINICAL_READ_ROLES;

// ============================================
// 🏥 ACTES CHIRURGICAUX
// ============================================

/**
 * Rôles autorisés à CRÉER un acte chirurgical.
 * ✅ Inclut : médecins (chirurgiens).
 */
export const ACTE_CHIRURGICAL_CREATE_ROLES = [
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,
];

/**
 * Rôles autorisés à LIRE les actes chirurgicaux.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const ACTE_CHIRURGICAL_READ_ROLES = CLINICAL_READ_ROLES;

/**
 * Rôles autorisés à MODIFIER un acte chirurgical.
 * ✅ Inclut : médecins.
 */
export const ACTE_CHIRURGICAL_UPDATE_ROLES = ACTE_CHIRURGICAL_CREATE_ROLES;

/**
 * Rôles autorisés à SUPPRIMER un acte chirurgical.
 * ✅ Réservé à : admin uniquement.
 */
export const ACTE_CHIRURGICAL_DELETE_ROLES = SUPER_ADMIN_ONLY;

// ============================================
// 👥 UTILISATEURS (USERS)
// ============================================

/**
 * Rôles autorisés à GÉRER les utilisateurs (création, suppression, liste).
 * ✅ Réservé à : admin uniquement.
 */
export const USER_MANAGEMENT_ROLES = SUPER_ADMIN_ONLY;

// ============================================
// 🏥 SOINS INFIRMIERS (NURSE ACTIONS)
// ============================================

/**
 * Rôles autorisés à EFFECTUER des actions de soins.
 * ✅ Inclut : médecins, infirmiers, aide-soignants.
 */
export const NURSE_ACTION_ROLES = [
  ...CLINICAL_WRITE_ROLES,
  StaffRole.AIDE_SOIGNANT,
];

/**
 * Rôles autorisés à LIRE les soins infirmiers.
 * ✅ Inclut : tous les rôles cliniques.
 */
export const NURSE_READ_ROLES = CLINICAL_READ_ROLES;

// ============================================
// 💬 MESSAGERIE INTER-STRUCTURE
// ============================================

/**
 * Rôles autorisés à UTILISER la messagerie.
 * ✅ Inclut : direction, médecins, secrétaires.
 */
export const MESSAGE_ROLES = [
  ...ADMIN_ONLY_ROLES,
  ...ALL_MEDICAL_ROLES,
  StaffRole.SECRETAIRE,
];

// ============================================
// 🔐 MESSAGERIE SÉCURISÉE INTERNE AU STAFF
// ============================================

/**
 * Rôles autorisés à accéder à la messagerie sécurisée interne.
 * ✅ Tous les rôles staff cliniques/support autorisés à collaborer dans une structure.
 */
export const STAFF_MESSAGING_ROLES = [...CLINICAL_READ_ROLES];

/**
 * Rôles autorisés à créer des conversations de groupe/équipe.
 * ✅ Réservé aux rôles d'encadrement et d'organisation de service.
 */
export const STAFF_MESSAGING_GROUP_CREATOR_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.SECRETAIRE,
];

/**
 * Rôles autorisés à créer des conversations de coordination clinique/contextuelle.
 * ✅ Plus large qu'un groupe standard, pour permettre la collaboration de terrain.
 */
export const STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES = [
  ...STAFF_MESSAGING_GROUP_CREATOR_ROLES,
  StaffRole.MEDECIN_SIMPLE,
  StaffRole.INFIRMIER_SIMPLE,
  StaffRole.PHARMACIEN,
  StaffRole.LABORANTIN,
];

/**
 * Rôles autorisés à modérer les participants d'une conversation.
 * ✅ Encadrement médical/soignant + administration.
 */
export const STAFF_MESSAGING_MODERATOR_ROLES = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,
  StaffRole.SUPER_ADMIN,
];

// ============================================
// 🤖 IA & ANALYTICS
// ============================================

export const IA_ACCESS_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors (Analyse de consultation)
  ...SENIOR_NURSING_ROLES,
];

// ============================================
// 📝 RAPPORTS & EXPORTS
// ============================================

/**
 * Rôles autorisés à EXPORTER les données cliniques.
 * ✅ Inclut : médecins seniors, secrétaires, infirmiers seniors, admin.
 */
export const DATA_EXPORT_ROLES = [
  // Admin & direction
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,

  // Médecins seniors
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.MEDECIN_SIMPLE,

  // Infirmiers seniors
  StaffRole.INFIRMIER_CHEF,
  StaffRole.INFIRMIER_SUPERVISEUR,

  // Pharmaciens & Labo
  StaffRole.PHARMACIEN,
  StaffRole.LABORANTIN,

  // Secrétaires
  StaffRole.SECRETAIRE,
];

// ============================================
// 🏥 PÔLES HOSPITALIERS (regroupements structurels)
// ============================================

/** Pôle Médical complet (tous médecins) */
export const POLE_MEDICAL = ALL_MEDICAL_ROLES;

/** Pôle Soins Infirmiers complet */
export const POLE_SOINS = [
  ...ALL_NURSING_ROLES,
  StaffRole.AIDE_SOIGNANT,
];

/** Pôle Médico-Technique (pharmacie + labo) */
export const POLE_MEDICO_TECHNIQUE = [
  StaffRole.PHARMACIEN,
  StaffRole.LABORANTIN,
  StaffRole.TECHNICIEN_LABO,
];

/** Pôle Administratif */
export const POLE_ADMINISTRATIF = ADMINISTRATIVE_ROLES;

/** Tous les rôles de l'hôpital (hors SUPER_ADMIN) */
export const ALL_HOSPITAL_ROLES = [
  ...POLE_MEDICAL,
  ...POLE_SOINS,
  ...POLE_MEDICO_TECHNIQUE,
  ...POLE_ADMINISTRATIF,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.SUPER_ADMIN,
];

// ============================================
// 🧾 RÉFÉRENTIEL DIAGNOSTIQUE (normalisation CIM-10)
// ============================================

/** Lecture/autocomplétion du référentiel diagnostique : tous les rôles cliniques. */
export const DIAGNOSIS_CATALOG_READ_ROLES = CLINICAL_READ_ROLES;

/** Création/modification d'entrées locales du référentiel (copy-on-write). */
export const DIAGNOSIS_CATALOG_MANAGE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
];

/** Désactivation logique d'une entrée locale : direction uniquement. */
export const DIAGNOSIS_CATALOG_DELETE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

/** File de revue des correspondances automatiques (AUTO_FUZZY / UNMAPPED). */
export const DIAGNOSIS_REVIEW_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.INFORMATICIEN,
];

// ============================================
// 📊 ANALYTIQUE (statistiques, épidémiologie)
// ============================================

/** Vision globale de l'hôpital (jamais inter-hôpitaux : le tenant reste le périmètre). */
export const ANALYTICS_GLOBAL_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.COMPTABLE,
];

/** Vision scopée département (les guards appliquent le périmètre service). */
export const ANALYTICS_DEPARTMENT_ROLES = [
  ...ANALYTICS_GLOBAL_ROLES,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
  StaffRole.ADMIN_LABO_IMAGERIE,
];

export const ANALYTICS_PHARMACY_ROLES = [
  ...ANALYTICS_GLOBAL_ROLES,
  StaffRole.PHARMACIEN,
  StaffRole.ADMIN_PHARMACIE,
];

export const ANALYTICS_LAB_ROLES = [
  ...ANALYTICS_GLOBAL_ROLES,
  StaffRole.LABORANTIN,
  StaffRole.ADMIN_LABO_IMAGERIE,
  StaffRole.TECHNICIEN_LABO,
  StaffRole.TECHNICIEN_IMAGERIE,
];

/** Export : strictement global (un export sort du périmètre départemental). */
export const ANALYTICS_EXPORT_ROLES = [...ANALYTICS_GLOBAL_ROLES];

// ============================================
// 🔬 RECHERCHE (études par hôpital, pseudonymisées, auditées)
// ============================================

/** Créer/soumettre une étude : directions médicales et encadrement clinique. */
export const RESEARCH_CREATE_ROLES = [
  ...ANALYTICS_GLOBAL_ROLES,
  StaffRole.MEDECIN_CHEF_SERVICE,
  StaffRole.MEDECIN_SUPERVISEUR,
];

/** Approuver/refuser : séparation des tâches stricte (jamais le créateur). */
export const RESEARCH_APPROVE_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
];

/** Lancer une étude approuvée. */
export const RESEARCH_RUN_ROLES = [
  ...RESEARCH_CREATE_ROLES,
  StaffRole.INFORMATICIEN,
];

/** Exporter (pseudonymisé/agrégé) : le plus restreint. */
export const RESEARCH_EXPORT_ROLES = [
  StaffRole.SUPER_ADMIN,
  StaffRole.MEDECIN_DIRECTEUR,
];

// ============================================
// 🔍 UTILITAIRES
// ============================================

/**
 * Déterminer si un rôle peut lire des données sensibles (patients, consultations).
 */
export function hasReadAccess(role: StaffRole): boolean {
  return CLINICAL_READ_ROLES.includes(role);
}

/**
 * Déterminer si un rôle peut créer/modifier des données cliniques.
 */
export function hasWriteAccess(role: StaffRole): boolean {
  return CLINICAL_WRITE_ROLES.includes(role);
}

/**
 * Déterminer si un rôle peut administrer le système.
 */
export function isAdmin(role: StaffRole): boolean {
  return ADMIN_ONLY_ROLES.includes(role);
}

/**
 * Déterminer si un rôle est un superviseur (chef de service, superviseur).
 */
export function isSupervisor(role: StaffRole): boolean {
  return (
    MEDICAL_SUPERVISORY_ROLES.includes(role) ||
    NURSING_SUPERVISORY_ROLES.includes(role)
  );
}

/**
 * Déterminer si un rôle est un stagiaire.
 */
export function isIntern(role: StaffRole): boolean {
  return (
    role === StaffRole.MEDECIN_STAGIAIRE ||
    role === StaffRole.INFIRMIER_STAGIAIRE
  );
}
