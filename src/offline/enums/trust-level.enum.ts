// 📁 src/offline/enums/trust-level.enum.ts
// Niveau de confiance dynamique pour le mode offline

/**
 * 🔐 Trust Level - Niveau de confiance adaptatif
 * 
 * Définit les niveaux d'accès selon la durée offline et l'état de vérification.
 * Permet une sécurité adaptative sans frustrer l'utilisateur.
 */
export enum TrustLevel {
  /** ✅ Online, vérifié récemment - Accès complet */
  FULL = 'full',
  
  /** ⚠️ Offline < 6h - CRUD médical normal */
  DEGRADED = 'degraded',
  
  /** ⚠️ Offline 6-24h - Lecture + création seulement */
  LIMITED = 'limited',
  
  /** ❌ Offline > 24h - Lecture seule */
  BLOCKED = 'blocked',
}

/**
 * Configuration des durées pour chaque niveau (en millisecondes)
 */
export const TRUST_LEVEL_THRESHOLDS = {
  /** Durée max pour FULL trust (0 = online) */
  FULL: 0,
  
  /** Durée max pour DEGRADED trust (6 heures) */
  DEGRADED: 6 * 60 * 60 * 1000,
  
  /** Durée max pour LIMITED trust (24 heures) */
  LIMITED: 24 * 60 * 60 * 1000,
  
  /** Au-delà de 24h = BLOCKED */
  BLOCKED: Infinity,
};

/**
 * Actions autorisées par niveau de confiance
 */
export const TRUST_LEVEL_PERMISSIONS: Record<TrustLevel, TrustLevelPermissions> = {
  [TrustLevel.FULL]: {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canValidate: true,
    canPrescribe: true,
    canAccessSensitiveData: true,
    canExportData: true,
    canSyncOperations: true,
    maxOperationsPerHour: Infinity,
  },
  [TrustLevel.DEGRADED]: {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: false, // Pas de suppression en mode dégradé
    canValidate: true,
    canPrescribe: true,
    canAccessSensitiveData: true,
    canExportData: false,
    canSyncOperations: true,
    maxOperationsPerHour: 500,
  },
  [TrustLevel.LIMITED]: {
    canRead: true,
    canCreate: true,
    canUpdate: false, // Pas de modification en mode limité
    canDelete: false,
    canValidate: false,
    canPrescribe: true, // Permet ordonnance d'urgence
    canAccessSensitiveData: false,
    canExportData: false,
    canSyncOperations: true,
    maxOperationsPerHour: 100,
  },
  [TrustLevel.BLOCKED]: {
    canRead: true, // Lecture seule
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canValidate: false,
    canPrescribe: false,
    canAccessSensitiveData: false,
    canExportData: false,
    canSyncOperations: false,
    maxOperationsPerHour: 0,
  },
};

/**
 * Interface des permissions par niveau
 */
export interface TrustLevelPermissions {
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canValidate: boolean;
  canPrescribe: boolean;
  canAccessSensitiveData: boolean;
  canExportData: boolean;
  canSyncOperations: boolean;
  maxOperationsPerHour: number;
}

/**
 * Calcule le niveau de confiance en fonction de la durée offline
 */
export function calculateTrustLevel(offlineDurationMs: number, isOnline: boolean): TrustLevel {
  if (isOnline) {
    return TrustLevel.FULL;
  }

  if (offlineDurationMs <= TRUST_LEVEL_THRESHOLDS.DEGRADED) {
    return TrustLevel.DEGRADED;
  }

  if (offlineDurationMs <= TRUST_LEVEL_THRESHOLDS.LIMITED) {
    return TrustLevel.LIMITED;
  }

  return TrustLevel.BLOCKED;
}

/**
 * Vérifie si une action est autorisée pour un niveau de confiance donné
 */
export function isActionAllowed(
  trustLevel: TrustLevel,
  action: keyof TrustLevelPermissions,
): boolean {
  const permissions = TRUST_LEVEL_PERMISSIONS[trustLevel];
  const value = permissions[action];
  return typeof value === 'boolean' ? value : value > 0;
}

