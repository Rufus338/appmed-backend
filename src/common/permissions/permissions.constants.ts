import { StaffRole } from '../../staff/staff.entity';

// Actions possibles dans le système
export enum Permission {
  // CRUD de base
  CREATE = 'CREATE',
  READ = 'READ',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  
  // Actions spécialisées
  VALIDATE = 'VALIDATE',
  EXPORT = 'EXPORT',
  TRANSFER = 'TRANSFER',
  ARCHIVE = 'ARCHIVE',
  ANALYZE = 'ANALYZE',
  PRESCRIBE = 'PRESCRIBE',
  ADMINISTER = 'ADMINISTER',
  
  // Actions administratives
  MANAGE_STAFF = 'MANAGE_STAFF',
  VIEW_STATISTICS = 'VIEW_STATISTICS',
  MANAGE_STRUCTURE = 'MANAGE_STRUCTURE',
}

// Modules métier du système
export enum ResourceType {
  PATIENT = 'PATIENT',
  CONSULTATION = 'CONSULTATION',
  EXAMINATION = 'EXAMINATION',
  PRESCRIPTION = 'PRESCRIPTION',
  MEDICAL_RECORD = 'MEDICAL_RECORD',
  SURGICAL_ACT = 'SURGICAL_ACT',
  NURSE_OBSERVATION = 'NURSE_OBSERVATION',
  NURSE_ACTION = 'NURSE_ACTION',
  MEDICATION_ADMINISTRATION = 'MEDICATION_ADMINISTRATION',
  DASHBOARD = 'DASHBOARD',
  STAFF = 'STAFF',
}

// Matrice de permissions par module métier
export const PERMISSION_MATRIX: Record<ResourceType, Record<Permission, StaffRole[]>> = {
  [ResourceType.PATIENT]: {
    [Permission.CREATE]: [StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL],
    [Permission.DELETE]: [StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL],
    [Permission.TRANSFER]: [StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL],
    [Permission.ARCHIVE]: [StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.CONSULTATION]: {
    [Permission.CREATE]: [StaffRole.MEDECIN],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN],
    [Permission.DELETE]: [StaffRole.MEDECIN],
    [Permission.VALIDATE]: [StaffRole.MEDECIN],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.ANALYZE]: [StaffRole.MEDECIN],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.EXAMINATION]: {
    [Permission.CREATE]: [StaffRole.MEDECIN, StaffRole.LABO],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN, StaffRole.LABO],
    [Permission.DELETE]: [StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [StaffRole.MEDECIN],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL],
    [Permission.ANALYZE]: [StaffRole.MEDECIN, StaffRole.LABO],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.PRESCRIPTION]: {
    [Permission.CREATE]: [StaffRole.MEDECIN],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN],
    [Permission.DELETE]: [StaffRole.MEDECIN],
    [Permission.VALIDATE]: [StaffRole.MEDECIN],
    [Permission.PRESCRIBE]: [StaffRole.MEDECIN],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.MEDICAL_RECORD]: {
    [Permission.CREATE]: [StaffRole.MEDECIN],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.DELETE]: [StaffRole.MEDECIN],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [StaffRole.MEDECIN],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.SURGICAL_ACT]: {
    [Permission.CREATE]: [StaffRole.MEDECIN],
    [Permission.READ]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.DELETE]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [StaffRole.MEDECIN],
    [Permission.EXPORT]: [StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.NURSE_OBSERVATION]: {
    [Permission.CREATE]: [StaffRole.INFIRMIER],
    [Permission.READ]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.DELETE]: [StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.EXPORT]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.NURSE_ACTION]: {
    [Permission.CREATE]: [StaffRole.INFIRMIER],
    [Permission.READ]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.INFIRMIER],
    [Permission.DELETE]: [StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL],
    [Permission.EXPORT]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.MEDICATION_ADMINISTRATION]: {
    [Permission.CREATE]: [StaffRole.INFIRMIER],
    [Permission.READ]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.INFIRMIER],
    [Permission.DELETE]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.ADMINISTER]: [StaffRole.INFIRMIER],
    [Permission.EXPORT]: [StaffRole.INFIRMIER, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.DASHBOARD]: {
    [Permission.VIEW_STATISTICS]: [StaffRole.ADMIN_LOCAL],
    [Permission.READ]: [StaffRole.ADMIN_LOCAL],
    [Permission.EXPORT]: [StaffRole.ADMIN_LOCAL],
    [Permission.CREATE]: [],
    [Permission.UPDATE]: [],
    [Permission.DELETE]: [],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.MANAGE_STAFF]: [],
    [Permission.MANAGE_STRUCTURE]: [],
  },

  [ResourceType.STAFF]: {
    [Permission.MANAGE_STAFF]: [StaffRole.ADMIN_LOCAL],
    [Permission.CREATE]: [StaffRole.ADMIN_LOCAL],
    [Permission.READ]: [StaffRole.ADMIN_LOCAL],
    [Permission.UPDATE]: [StaffRole.ADMIN_LOCAL],
    [Permission.DELETE]: [StaffRole.ADMIN_LOCAL],
    [Permission.MANAGE_STRUCTURE]: [StaffRole.ADMIN_LOCAL],
    [Permission.VALIDATE]: [],
    [Permission.TRANSFER]: [],
    [Permission.ARCHIVE]: [],
    [Permission.ANALYZE]: [],
    [Permission.PRESCRIBE]: [],
    [Permission.ADMINISTER]: [],
    [Permission.VIEW_STATISTICS]: [],
    [Permission.EXPORT]: [],
  },
};

// Configuration des permissions par contexte
export interface PermissionContext {
  resource: ResourceType;
  action: Permission;
  requireOwnership?: boolean; // L'utilisateur doit être propriétaire de la ressource
  allowCrossStructure?: boolean; // Autoriser l'accès inter-structures
  additionalChecks?: string[]; // Vérifications supplémentaires
}

// Permissions complexes combinant plusieurs actions
export const COMPLEX_PERMISSIONS = {
  FULL_MEDICAL_ACCESS: [Permission.CREATE, Permission.READ, Permission.UPDATE, Permission.VALIDATE],
  NURSE_CARE_ACCESS: [Permission.CREATE, Permission.READ, Permission.UPDATE, Permission.ADMINISTER],
  ADMIN_MANAGEMENT: [Permission.MANAGE_STAFF, Permission.MANAGE_STRUCTURE, Permission.VIEW_STATISTICS],
  READ_ONLY_ACCESS: [Permission.READ, Permission.EXPORT],
} as const; 