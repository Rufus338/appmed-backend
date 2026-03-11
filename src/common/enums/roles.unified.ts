// 📁 src/common/enums/roles.unified.ts

/**
 * SYSTÈME DE RÔLES UNIFIÉ
 * 
 * Ce fichier centralise tous les rôles du système médical
 * Basé sur l'enum StaffRole existant avec harmonisation complète
 */

// Enum principal unifié basé sur StaffRole
export enum UnifiedRole {
  // Rôles médicaux (basés sur StaffRole)
  MEDECIN = 'MEDECIN',          // Médecin/Docteur
  INFIRMIER = 'INFIRMIER',      // Infirmier/Nurse
  SECRETAIRE = 'SECRETAIRE',    // Secrétaire médical
  LABO = 'LABO',                // Technicien laboratoire
  
  // Rôles administratifs
  ADMIN_LOCAL = 'ADMIN_LOCAL',  // Admin local (manager)
  ADMIN = 'ADMIN',              // Super admin système
  
  // Rôle utilisateur standard
  USER = 'USER',                // Patient/Utilisateur standard
}

// Alias pour compatibilité avec StaffRole
export const StaffRole = UnifiedRole;

// Mapping vers l'ancien système UserRole pour compatibilité
export const UserRoleMapping = {
  [UnifiedRole.ADMIN]: 'admin',
  [UnifiedRole.ADMIN_LOCAL]: 'manager', 
  [UnifiedRole.MEDECIN]: 'doctor',
  [UnifiedRole.INFIRMIER]: 'nurse',
  [UnifiedRole.SECRETAIRE]: 'user', // Accès limité
  [UnifiedRole.LABO]: 'user',       // Accès limité
  [UnifiedRole.USER]: 'user',
} as const;

// Mapping inverse pour la compatibilité
export const RoleFromUserRole = {
  'admin': UnifiedRole.ADMIN,
  'manager': UnifiedRole.ADMIN_LOCAL,
  'doctor': UnifiedRole.MEDECIN,
  'nurse': UnifiedRole.INFIRMIER,
  'user': UnifiedRole.USER,
} as const;

// Hiérarchie des rôles (pour les autorisations)
export const RoleHierarchy = {
  [UnifiedRole.ADMIN]: 6,
  [UnifiedRole.ADMIN_LOCAL]: 5,
  [UnifiedRole.MEDECIN]: 4,
  [UnifiedRole.INFIRMIER]: 3,
  [UnifiedRole.SECRETAIRE]: 2,
  [UnifiedRole.LABO]: 2,
  [UnifiedRole.USER]: 1,
} as const;

// Groupes de rôles pour les permissions
export const RoleGroups = {
  // Personnel médical avec accès aux données patients
  MEDICAL_STAFF: [UnifiedRole.MEDECIN, UnifiedRole.INFIRMIER],
  
  // Personnel administratif
  ADMIN_STAFF: [UnifiedRole.ADMIN, UnifiedRole.ADMIN_LOCAL, UnifiedRole.SECRETAIRE],
  
  // Personnel technique
  TECHNICAL_STAFF: [UnifiedRole.LABO],
  
  // Tous les membres du personnel
  ALL_STAFF: [
    UnifiedRole.MEDECIN, 
    UnifiedRole.INFIRMIER, 
    UnifiedRole.SECRETAIRE, 
    UnifiedRole.LABO, 
    UnifiedRole.ADMIN_LOCAL,
    UnifiedRole.ADMIN
  ],
  
  // Rôles pouvant prescrire
  PRESCRIBERS: [UnifiedRole.MEDECIN],
  
  // Rôles pouvant gérer le personnel
  MANAGERS: [UnifiedRole.ADMIN, UnifiedRole.ADMIN_LOCAL],
} as const;

// Fonctions utilitaires
export class RoleUtils {
  /**
   * Vérifier si un rôle peut gérer un autre rôle
   */
  static canManageRole(managerRole: UnifiedRole, targetRole: UnifiedRole): boolean {
    return RoleHierarchy[managerRole] > RoleHierarchy[targetRole];
  }

  /**
   * Vérifier si un rôle appartient à un groupe
   */
  static isInGroup(role: UnifiedRole, group: keyof typeof RoleGroups): boolean {
    // RoleGroups entries are readonly tuples because of `as const`.
    // Cast to a readonly array type to avoid converting readonly -> mutable.
    return (RoleGroups[group] as readonly UnifiedRole[]).includes(role);
  }

  /**
   * Obtenir le niveau hiérarchique d'un rôle
   */
  static getRoleLevel(role: UnifiedRole): number {
    return RoleHierarchy[role] || 0;
  }

  /**
   * Vérifier si un rôle est médical (accès aux données patients)
   */
  static isMedicalRole(role: UnifiedRole): boolean {
    return this.isInGroup(role, 'MEDICAL_STAFF');
  }

  /**
   * Vérifier si un rôle peut prescrire
   */
  static canPrescribe(role: UnifiedRole): boolean {
    return this.isInGroup(role, 'PRESCRIBERS');
  }

  /**
   * Vérifier si un rôle est administratif
   */
  static isAdminRole(role: UnifiedRole): boolean {
    return this.isInGroup(role, 'MANAGERS');
  }

  /**
   * Convertir vers l'ancien format UserRole pour compatibilité
   */
  static toUserRole(role: UnifiedRole): string {
    return UserRoleMapping[role] || 'user';
  }

  /**
   * Convertir depuis l'ancien format UserRole
   */
  static fromUserRole(userRole: string): UnifiedRole {
    return RoleFromUserRole[userRole as keyof typeof RoleFromUserRole] || UnifiedRole.USER;
  }

  /**
   * Obtenir tous les rôles disponibles
   */
  static getAllRoles(): UnifiedRole[] {
    return Object.values(UnifiedRole);
  }

  /**
   * Obtenir les rôles d'un niveau hiérarchique donné ou inférieur
   */
  static getRolesByMaxLevel(maxLevel: number): UnifiedRole[] {
    return this.getAllRoles().filter(role => this.getRoleLevel(role) <= maxLevel);
  }
}

// Export par défaut pour compatibilité
export default UnifiedRole; 