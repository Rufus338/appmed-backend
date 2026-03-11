import { Injectable, Logger } from '@nestjs/common';
import { UnifiedRole, RoleUtils, UserRoleMapping } from '../enums/roles.unified';

// Permissions disponibles dans le système
export enum Permission {
  // User management
  USER_CREATE = 'user:create',
  USER_READ = 'user:read',
  USER_UPDATE = 'user:update',
  USER_DELETE = 'user:delete',
  
  // Staff management
  STAFF_CREATE = 'staff:create',
  STAFF_READ = 'staff:read',
  STAFF_UPDATE = 'staff:update',
  STAFF_DELETE = 'staff:delete',
  
  // Patient management
  PATIENT_CREATE = 'patient:create',
  PATIENT_READ = 'patient:read',
  PATIENT_UPDATE = 'patient:update',
  PATIENT_DELETE = 'patient:delete',
  
  // Medical records
  MEDICAL_RECORD_CREATE = 'medical_record:create',
  MEDICAL_RECORD_READ = 'medical_record:read',
  MEDICAL_RECORD_UPDATE = 'medical_record:update',
  MEDICAL_RECORD_DELETE = 'medical_record:delete',
  
  // Consultations
  CONSULTATION_CREATE = 'consultation:create',
  CONSULTATION_READ = 'consultation:read',
  CONSULTATION_UPDATE = 'consultation:update',
  CONSULTATION_DELETE = 'consultation:delete',
  
  // Prescriptions / Ordonnances
  PRESCRIPTION_CREATE = 'prescription:create',
  PRESCRIPTION_READ = 'prescription:read',
  PRESCRIPTION_UPDATE = 'prescription:update',
  PRESCRIPTION_DELETE = 'prescription:delete',
  
  // Actes chirurgicaux
  SURGICAL_ACT_CREATE = 'surgical_act:create',
  SURGICAL_ACT_READ = 'surgical_act:read',
  SURGICAL_ACT_UPDATE = 'surgical_act:update',
  SURGICAL_ACT_DELETE = 'surgical_act:delete',
  
  // Examens
  EXAM_CREATE = 'exam:create',
  EXAM_READ = 'exam:read',
  EXAM_UPDATE = 'exam:update',
  EXAM_DELETE = 'exam:delete',
  
  // Laboratoire
  LAB_RESULT_CREATE = 'lab_result:create',
  LAB_RESULT_READ = 'lab_result:read',
  LAB_RESULT_UPDATE = 'lab_result:update',
  LAB_RESULT_DELETE = 'lab_result:delete',
  
  // Hospitalisation
  HOSPITALIZATION_CREATE = 'hospitalization:create',
  HOSPITALIZATION_READ = 'hospitalization:read',
  HOSPITALIZATION_UPDATE = 'hospitalization:update',
  HOSPITALIZATION_DELETE = 'hospitalization:delete',
  
  // System admin
  SYSTEM_CONFIG = 'system:config',
  AUDIT_READ = 'audit:read',
}

// Matrice de permissions par rôle unifié
const ROLE_PERMISSIONS: Record<UnifiedRole, Permission[]> = {
  [UnifiedRole.ADMIN]: [
    // Super admin - tous les droits
    ...Object.values(Permission),
  ],
  
  [UnifiedRole.ADMIN_LOCAL]: [
    // Admin local/Manager - gestion complète sauf config système
    Permission.STAFF_CREATE,
    Permission.STAFF_READ,
    Permission.STAFF_UPDATE,
    Permission.STAFF_DELETE,
    Permission.PATIENT_CREATE,
    Permission.PATIENT_READ,
    Permission.PATIENT_UPDATE,
    Permission.PATIENT_DELETE,
    Permission.MEDICAL_RECORD_READ,
    Permission.CONSULTATION_READ,
    Permission.PRESCRIPTION_READ,
    Permission.SURGICAL_ACT_READ,
    Permission.EXAM_READ,
    Permission.LAB_RESULT_READ,
    Permission.HOSPITALIZATION_READ,
    Permission.AUDIT_READ,
  ],
  
  [UnifiedRole.MEDECIN]: [
    // Médecin - activités médicales complètes
    Permission.PATIENT_CREATE,
    Permission.PATIENT_READ,
    Permission.PATIENT_UPDATE,
    Permission.MEDICAL_RECORD_CREATE,
    Permission.MEDICAL_RECORD_READ,
    Permission.MEDICAL_RECORD_UPDATE,
    Permission.MEDICAL_RECORD_DELETE,
    Permission.CONSULTATION_CREATE,
    Permission.CONSULTATION_READ,
    Permission.CONSULTATION_UPDATE,
    Permission.CONSULTATION_DELETE,
    Permission.PRESCRIPTION_CREATE,
    Permission.PRESCRIPTION_READ,
    Permission.PRESCRIPTION_UPDATE,
    Permission.PRESCRIPTION_DELETE,
    Permission.SURGICAL_ACT_CREATE,
    Permission.SURGICAL_ACT_READ,
    Permission.SURGICAL_ACT_UPDATE,
    Permission.SURGICAL_ACT_DELETE,
    Permission.EXAM_CREATE,
    Permission.EXAM_READ,
    Permission.EXAM_UPDATE,
    Permission.LAB_RESULT_READ,
    Permission.HOSPITALIZATION_CREATE,
    Permission.HOSPITALIZATION_READ,
    Permission.HOSPITALIZATION_UPDATE,
    Permission.STAFF_READ, // Peut voir les autres staff
  ],
  
  [UnifiedRole.INFIRMIER]: [
    // Infirmier - soins et observations
    Permission.PATIENT_READ,
    Permission.PATIENT_UPDATE, // Mise à jour limitée
    Permission.MEDICAL_RECORD_READ,
    Permission.MEDICAL_RECORD_UPDATE, // Observations infirmières
    Permission.CONSULTATION_READ,
    Permission.PRESCRIPTION_READ,
    Permission.EXAM_READ,
    Permission.LAB_RESULT_READ,
    Permission.HOSPITALIZATION_READ,
    Permission.HOSPITALIZATION_UPDATE, // Suivi hospitalisation
    Permission.STAFF_READ, // Peut voir les collègues
  ],
  
  [UnifiedRole.SECRETAIRE]: [
    // Secrétaire - gestion administrative
    Permission.PATIENT_CREATE,
    Permission.PATIENT_READ,
    Permission.PATIENT_UPDATE, // Infos administratives
    Permission.CONSULTATION_CREATE, // Planification
    Permission.CONSULTATION_READ,
    Permission.CONSULTATION_UPDATE, // Planification
    Permission.EXAM_CREATE, // Planification
    Permission.EXAM_READ,
    Permission.STAFF_READ, // Liste du personnel
  ],
  
  [UnifiedRole.LABO]: [
    // Technicien laboratoire
    Permission.PATIENT_READ, // Infos nécessaires
    Permission.LAB_RESULT_CREATE,
    Permission.LAB_RESULT_READ,
    Permission.LAB_RESULT_UPDATE,
    Permission.EXAM_READ, // Demandes d'examens
    Permission.EXAM_UPDATE, // Résultats
  ],
  
  [UnifiedRole.USER]: [
    // Utilisateur standard (patient)
    Permission.PATIENT_READ, // Son propre dossier uniquement
    Permission.MEDICAL_RECORD_READ, // Son propre dossier
    Permission.CONSULTATION_READ, // Ses consultations
    Permission.PRESCRIPTION_READ, // Ses ordonnances
    Permission.EXAM_READ, // Ses examens
    Permission.LAB_RESULT_READ, // Ses résultats
    Permission.HOSPITALIZATION_READ, // Ses hospitalisations
  ],
};

/**
 * Service de permissions unifié et optimisé
 * 
 * Centralise toute la logique d'autorisation basée sur UnifiedRole
 * Matrice de permissions avec vérifications contextuelles
 */
@Injectable()
export class PermissionsService {
  private readonly logger = new Logger(PermissionsService.name);

  /**
   * Vérifier si un utilisateur a une permission spécifique
   */
  hasPermission(userRole: UnifiedRole | string, permission: Permission): boolean {
    const role = typeof userRole === 'string' ? RoleUtils.fromUserRole(userRole) : userRole;
    const permissions = ROLE_PERMISSIONS[role] || [];
    return permissions.includes(permission);
  }

  /**
   * Vérifier si un utilisateur peut accéder à une ressource spécifique
   */
  canAccessResource(
    userRole: UnifiedRole | string,
    permission: Permission,
    resourceUserId?: number,
    currentUserId?: number,
  ): boolean {
    // Vérification de base de permission
    if (!this.hasPermission(userRole, permission)) {
      return false;
    }

    const role = typeof userRole === 'string' ? RoleUtils.fromUserRole(userRole) : userRole;

    // Pour les utilisateurs standards, vérifier qu'ils accèdent à leurs propres données
    if (role === UnifiedRole.USER && resourceUserId && currentUserId) {
      return resourceUserId === currentUserId;
    }

    return true;
  }

  /**
   * Obtenir toutes les permissions d'un rôle
   */
  getRolePermissions(userRole: UnifiedRole | string): Permission[] {
    const role = typeof userRole === 'string' ? RoleUtils.fromUserRole(userRole) : userRole;
    return ROLE_PERMISSIONS[role] || [];
  }

  /**
   * Vérifier si un rôle peut gérer un autre rôle
   */
  canManageRole(managerRole: UnifiedRole | string, targetRole: UnifiedRole | string): boolean {
    const manager = typeof managerRole === 'string' ? RoleUtils.fromUserRole(managerRole) : managerRole;
    const target = typeof targetRole === 'string' ? RoleUtils.fromUserRole(targetRole) : targetRole;

    return RoleUtils.canManageRole(manager, target);
  }

  /**
   * Vérifier si un utilisateur peut effectuer une action CRUD
   */
  canPerformCrud(
    userRole: UnifiedRole | string,
    resource: string,
    action: 'create' | 'read' | 'update' | 'delete',
  ): boolean {
    const permissionKey = `${resource}:${action}` as Permission;
    return this.hasPermission(userRole, permissionKey);
  }

  /**
   * Vérifier les permissions complexes (avec contexte)
   */
  checkComplexPermission(context: {
    userRole: UnifiedRole | string;
    userId: number;
    staffId?: number;
    resource: string;
    action: string;
    targetUserId?: number;
    departmentId?: number;
  }): boolean {
    const role = typeof context.userRole === 'string' ? 
      RoleUtils.fromUserRole(context.userRole) : context.userRole;

    const permissionKey = `${context.resource}:${context.action}` as Permission;
    
    // Vérification de base
    if (!this.hasPermission(role, permissionKey)) {
      return false;
    }

    // Vérifications contextuelles
    if (context.targetUserId && context.userId) {
      // Utilisateurs standards ne peuvent accéder qu'à leurs propres données
      if (role === UnifiedRole.USER && context.targetUserId !== context.userId) {
        return false;
      }
    }

    // Vérifications spécialisées par rôle
    return this.checkSpecializedPermission(role, context);
  }

  /**
   * Vérifications spécialisées par type de rôle
   */
  private checkSpecializedPermission(role: UnifiedRole, context: any): boolean {
    switch (role) {
      case UnifiedRole.SECRETAIRE:
        return this.checkSecretaireAccess(context);
      
      case UnifiedRole.LABO:
        return this.checkLabAccess(context);
      
      case UnifiedRole.INFIRMIER:
        return this.checkInfirmierAccess(context);
      
      default:
        return true; // Autres rôles ont accès complet dans leur domaine
    }
  }

  private checkSecretaireAccess(context: any): boolean {
    // Secrétaire : accès limité aux données administratives
    const restrictedResources = ['medical_record', 'prescription', 'surgical_act'];
    
    if (restrictedResources.includes(context.resource) && 
        ['create', 'update', 'delete'].includes(context.action)) {
      return false;
    }
    
    return true;
  }

  private checkLabAccess(context: any): boolean {
    // Labo : accès uniquement aux examens et résultats
    const allowedResources = ['exam', 'lab_result', 'patient'];
    
    if (!allowedResources.includes(context.resource)) {
      return context.action === 'read'; // Lecture seule pour autres ressources
    }
    
    return true;
  }

  private checkInfirmierAccess(context: any): boolean {
    // Infirmier : pas de prescription ni actes chirurgicaux
    if (context.resource === 'prescription' && 
        ['create', 'update', 'delete'].includes(context.action)) {
      return false;
    }
    
    if (context.resource === 'surgical_act') {
      return context.action === 'read';
    }
    
    return true;
  }

  /**
   * Logging des vérifications de permissions
   */
  logPermissionCheck(
    userId: number,
    permission: Permission,
    granted: boolean,
    context?: any,
  ): void {
    const logData = {
      userId,
      permission,
      granted,
      timestamp: new Date().toISOString(),
      context: context ? JSON.stringify(context) : undefined,
    };

    if (granted) {
      this.logger.log(`Permission accordée: ${JSON.stringify(logData)}`);
    } else {
      this.logger.warn(`Permission refusée: ${JSON.stringify(logData)}`);
    }
  }

  /**
   * Obtenir les rôles qu'un utilisateur peut gérer
   */
  getManagedRoles(managerRole: UnifiedRole | string): UnifiedRole[] {
    const role = typeof managerRole === 'string' ? RoleUtils.fromUserRole(managerRole) : managerRole;
    const managerLevel = RoleUtils.getRoleLevel(role);
    
    return RoleUtils.getRolesByMaxLevel(managerLevel - 1);
  }

  /**
   * Vérifier si un rôle a accès aux données médicales
   */
  hasMedicalAccess(userRole: UnifiedRole | string): boolean {
    const role = typeof userRole === 'string' ? RoleUtils.fromUserRole(userRole) : userRole;
    return RoleUtils.isMedicalRole(role) || RoleUtils.isAdminRole(role);
  }

  /**
   * Vérifier si un rôle peut prescrire
   */
  canPrescribe(userRole: UnifiedRole | string): boolean {
    const role = typeof userRole === 'string' ? RoleUtils.fromUserRole(userRole) : userRole;
    return RoleUtils.canPrescribe(role);
  }
} 