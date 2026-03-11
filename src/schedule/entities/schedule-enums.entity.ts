// 📁 src/schedule/entities/schedule-enums.entity.ts
// Enums partagés pour les programmes hospitaliers
// ⚠️ Extrait de daily-schedule.entity.ts avant suppression

/**
 * Type de programme hospitalier
 */
export enum ScheduleType {
  PERMANENCE = 'PERMANENCE',       // Service de jour normal
  BLOC_OPERATOIRE = 'BLOC_OPERATOIRE', // Programme de bloc opératoire
}

/**
 * Statut du programme
 * Workflow: DRAFT → CONFIRMED → ACTIVE → COMPLETED → ARCHIVED
 */
export enum ScheduleStatus {
  DRAFT = 'DRAFT',           // Brouillon, modifiable
  CONFIRMED = 'CONFIRMED',   // Confirmé par chef de service
  ACTIVE = 'ACTIVE',         // Activé par ADMIN_LOCAL (référence officielle)
  COMPLETED = 'COMPLETED',   // Terminé (fin de période)
  CANCELLED = 'CANCELLED',   // Annulé
  ARCHIVED = 'ARCHIVED',     // Archivé (après expiration)
}

