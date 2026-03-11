// 📁 src/schedule/entities/schedule-assignment.entity.ts
// ⚠️ FICHIER CONSERVÉ UNIQUEMENT POUR LES ENUMS PARTAGÉS
// Les enums ScheduleRole, ShiftType, AssignmentStatus sont utilisés par le système périodique
// L'entité ScheduleAssignment elle-même est supprimée (remplacée par PeriodicStaffAssignment et PeriodicBlocStaffAssignment)

/**
 * Rôle dans le programme (différent du StaffRole)
 */
export enum ScheduleRole {
  SUPERVISOR = 'SUPERVISOR',           // Superviseur du créneau
  MEDECIN_RESPONSABLE = 'MEDECIN_RESPONSABLE', // Médecin responsable
  MEDECIN = 'MEDECIN',                 // Médecin
  INFIRMIER_CHEF = 'INFIRMIER_CHEF',   // Infirmier chef
  INFIRMIER = 'INFIRMIER',             // Infirmier
  AIDE_SOIGNANT = 'AIDE_SOIGNANT',     // Aide-soignant
  CHIRURGIEN = 'CHIRURGIEN',           // Chirurgien (bloc)
  ANESTHESISTE = 'ANESTHESISTE',       // Anesthésiste (bloc)
  INSTRUMENTISTE = 'INSTRUMENTISTE',   // Infirmier instrumentiste (bloc)
  // ⭐ Rôles pour programmes périodiques
  MEDECIN_CHEF_DU_JOUR = 'MEDECIN_CHEF_DU_JOUR', // Médecin chef du jour
  PERMANENT = 'PERMANENT',             // Permanent
  GARDIEN = 'GARDIEN',                 // Gardien
}

/**
 * Type de créneau horaire
 */
export enum ShiftType {
  MATIN = 'MATIN',               // 06h00 - 14h00
  APRES_MIDI = 'APRES_MIDI',     // 14h00 - 22h00
  NUIT = 'NUIT',                 // 22h00 - 06h00
  JOURNEE_COMPLETE = 'JOURNEE_COMPLETE', // 08h00 - 18h00
  GARDE_24H = 'GARDE_24H',       // 08h00 - 08h00 (24h)
}

/**
 * Statut de l'assignation
 */
export enum AssignmentStatus {
  PENDING = 'PENDING',       // En attente de confirmation
  CONFIRMED = 'CONFIRMED',   // Confirmé par le staff
  PRESENT = 'PRESENT',       // Présent (check-in effectué)
  ABSENT = 'ABSENT',         // Absent
  REPLACED = 'REPLACED',     // Remplacé par un autre staff
}

