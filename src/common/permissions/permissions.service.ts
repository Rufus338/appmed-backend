import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { StaffRole } from '../../staff/staff.entity';
import { UserRole } from '../../user/user.entity';
import { 
  Permission, 
  ResourceType, 
  PERMISSION_MATRIX, 
  PermissionContext,
  COMPLEX_PERMISSIONS 
} from './permissions.constants';

export interface StaffContext {
  staffId: number;
  staffRole: StaffRole;
  structureId: number;
  userId: number;
  email: string;
}

export interface UserContext {
  userId: number;
  userRole: UserRole;
  email: string;
}

export interface PermissionResult {
  allowed: boolean;
  reason?: string;
  requiredRoles?: StaffRole[];
}

@Injectable()
export class PermissionsService {
  private readonly logger = new Logger(PermissionsService.name);

  /**
   * Vérifie si un staff a la permission pour une action sur une ressource
   */
  hasPermission(
    staff: StaffContext,
    resource: ResourceType,
    action: Permission,
    context?: Partial<PermissionContext>
  ): PermissionResult {
    try {
      // ✅ NOUVEAU : ADMIN_LOCAL (incluant USER propriétaires) a TOUS les droits
      if (staff.staffRole === 'ADMIN_LOCAL') {
        this.logger.debug(`Permission accordée (ADMIN): ${staff.staffRole} peut ${action} sur ${resource}`);
        return { allowed: true };
      }

      // Vérifier la matrice de permissions de base pour les autres rôles
      const allowedRoles = PERMISSION_MATRIX[resource]?.[action];
      
      if (!allowedRoles) {
        return {
          allowed: false,
          reason: `Action '${action}' non définie pour la ressource '${resource}'`
        };
      }

      if (allowedRoles.length === 0) {
        return {
          allowed: false,
          reason: `Action '${action}' non autorisée pour la ressource '${resource}'`
        };
      }

      // Vérifier si le rôle du staff est autorisé
      if (!allowedRoles.includes(staff.staffRole)) {
        return {
          allowed: false,
          reason: `Rôle '${staff.staffRole}' non autorisé pour '${action}' sur '${resource}'`,
          requiredRoles: allowedRoles
        };
      }

      // Vérifications contextuelles supplémentaires
      if (context) {
        const contextResult = this.checkContextualPermissions(staff, context);
        if (!contextResult.allowed) {
          return contextResult;
        }
      }

      this.logger.debug(`Permission accordée: ${staff.staffRole} peut ${action} sur ${resource}`);
      
      return { allowed: true };

    } catch (error) {
      this.logger.error(`Erreur lors de la vérification des permissions: ${(error as Error).message}`);
      return {
        allowed: false,
        reason: 'Erreur lors de la vérification des permissions'
      };
    }
  }

  /**
   * Vérifie si un staff a plusieurs permissions
   */
  hasMultiplePermissions(
    staff: StaffContext,
    resource: ResourceType,
    actions: Permission[],
    requireAll = true
  ): PermissionResult {
    const results = actions.map(action => 
      this.hasPermission(staff, resource, action)
    );

    if (requireAll) {
      // Toutes les permissions doivent être accordées
      const failedPermission = results.find(r => !r.allowed);
      if (failedPermission) {
        return failedPermission;
      }
      return { allowed: true };
    } else {
      // Au moins une permission doit être accordée
      const hasAnyPermission = results.some(r => r.allowed);
      if (hasAnyPermission) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: `Aucune des permissions requises n'est accordée: ${actions.join(', ')}`
      };
    }
  }

  /**
   * Vérifie les permissions complexes prédéfinies
   */
  hasComplexPermission(
    staff: StaffContext,
    resource: ResourceType,
    complexPermission: keyof typeof COMPLEX_PERMISSIONS
  ): PermissionResult {
    const actions = COMPLEX_PERMISSIONS[complexPermission];
    return this.hasMultiplePermissions(staff, resource, [...actions], true);
  }

  /**
   * Obtient toutes les permissions d'un staff pour une ressource
   */
  getStaffPermissions(
    staff: StaffContext,
    resource: ResourceType
  ): Permission[] {
    const resourcePermissions = PERMISSION_MATRIX[resource];
    if (!resourcePermissions) {
      return [];
    }

    return Object.entries(resourcePermissions)
      .filter(([_, allowedRoles]) => 
        allowedRoles.includes(staff.staffRole)
      )
      .map(([action, _]) => action as Permission);
  }

  /**
   * Vérifie si un staff peut accéder à une ressource avec propriété
   */
  canAccessResource(
    staff: StaffContext,
    resource: ResourceType,
    action: Permission,
    resourceOwnerId?: number,
    resourceStructureId?: number
  ): PermissionResult {
    // Vérification de permission de base
    const basePermission = this.hasPermission(staff, resource, action);
    if (!basePermission.allowed) {
      return basePermission;
    }

    // Vérification de propriété si nécessaire
    if (resourceOwnerId && resourceOwnerId !== staff.userId) {
      // Seuls certains rôles peuvent accéder aux ressources d'autres utilisateurs
      const canAccessOthersResources = [
        StaffRole.ADMIN_LOCAL,
        StaffRole.MEDECIN // Les médecins peuvent consulter les dossiers de leurs collègues
      ].includes(staff.staffRole);

      if (!canAccessOthersResources) {
        return {
          allowed: false,
          reason: 'Accès limité à vos propres ressources'
        };
      }
    }

    // Vérification de structure si nécessaire
    if (resourceStructureId && resourceStructureId !== staff.structureId) {
      return {
        allowed: false,
        reason: 'Accès limité aux ressources de votre structure'
      };
    }

    return { allowed: true };
  }

  /**
   * Génère un rapport de permissions pour debug/audit
   */
  generatePermissionReport(staff: StaffContext): object {
    const report: any = {
      staff: {
        id: staff.staffId,
        role: staff.staffRole,
        structureId: staff.structureId
      },
      permissions: {}
    };

    // Parcourir toutes les ressources
    Object.values(ResourceType).forEach(resource => {
      report.permissions[resource] = this.getStaffPermissions(staff, resource);
    });

    return report;
  }

  /**
   * Vérifie et lance une exception si permission refusée
   */
  enforcePermission(
    staff: StaffContext,
    resource: ResourceType,
    action: Permission,
    context?: Partial<PermissionContext>
  ): void {
    const result = this.hasPermission(staff, resource, action, context);
    
    if (!result.allowed) {
      this.logger.warn(
        `Permission refusée: ${staff.staffRole} (ID: ${staff.staffId}) ` +
        `tentative ${action} sur ${resource}. Raison: ${result.reason}`
      );
      
      throw new ForbiddenException(
        result.reason || 'Permission insuffisante'
      );
    }
  }

  /**
   * Vérifications contextuelles supplémentaires
   */
  private checkContextualPermissions(
    staff: StaffContext,
    context: Partial<PermissionContext>
  ): PermissionResult {
    // Vérification de propriété
    if (context.requireOwnership) {
      // Cette vérification devra être faite au niveau du contrôleur
      // avec les données spécifiques de la ressource
    }

    // Vérification inter-structures
    if (context.allowCrossStructure === false) {
      // Cette vérification devra être faite au niveau du contrôleur
      // avec les données spécifiques de la ressource
    }

    // Vérifications supplémentaires personnalisées
    if (context.additionalChecks) {
      // Implémentation future pour des vérifications métier spécifiques
    }

    return { allowed: true };
  }
} 