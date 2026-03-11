import { Injectable, ForbiddenException, Logger } from '@nestjs/common';
import { StaffRole } from '../staff/staff.entity';

@Injectable()
export class GranularPermissionsService {
  private readonly logger = new Logger(GranularPermissionsService.name);

  // Define permission matrix
  private readonly permissions: Partial<Record<StaffRole, Record<string, string[]>>> = {
    [StaffRole.MEDECIN]: {
      patient: ['read', 'create', 'update', 'delete'],
      consultation: ['read', 'create', 'update', 'delete'],
      examen: ['read', 'create', 'update', 'delete'],
      ordonnance: ['read', 'create', 'update', 'delete'],
      dossier_medical: ['read', 'create', 'update', 'delete'],
      acte_chirurgical: ['read', 'create', 'update', 'delete'],
    },
    [StaffRole.INFIRMIER]: {
      patient: ['read', 'update'],
      consultation: ['read', 'create', 'update'],
      examen: ['read', 'create'],
      ordonnance: ['read'],
      dossier_medical: ['read', 'create'],
      acte_chirurgical: ['read'],
    },
    [StaffRole.SECRETAIRE]: {
      patient: ['read', 'create', 'update'],
      consultation: ['read', 'create'],
      examen: ['read'],
      ordonnance: ['read'],
      dossier_medical: ['read', 'create'],
      acte_chirurgical: ['read'],
    },
    [StaffRole.LABO]: {
      patient: ['read'],
      consultation: ['read'],
      examen: ['read', 'create', 'update'],
      ordonnance: ['read'],
      dossier_medical: ['read'],
      acte_chirurgical: ['read'],
    },
    [StaffRole.ADMIN_LOCAL]: {
      patient: ['read', 'create', 'update', 'delete'],
      consultation: ['read', 'create', 'update', 'delete'],
      examen: ['read', 'create', 'update', 'delete'],
      ordonnance: ['read', 'create', 'update', 'delete'],
      dossier_medical: ['read', 'create', 'update', 'delete'],
      acte_chirurgical: ['read', 'create', 'update', 'delete'],
      staff: ['read', 'create', 'update', 'delete'],
      user: ['read', 'create', 'update', 'delete'],
      system: ['read', 'create', 'update', 'delete'],
    },
  };

  /**
   * Check if a role has permission for a specific resource and action
   */
  async checkPermission(
    role: StaffRole,
    resource: string,
    action: string,
  ): Promise<boolean> {
    try {
      // Admin local has most permissions
      if (role === StaffRole.ADMIN_LOCAL) {
        return true;
      }

      // Check role-specific permissions
      const rolePermissions = this.permissions[role];
      if (!rolePermissions) {
        this.logger.warn(`No permissions defined for role: ${role}`);
        return false;
      }

      const resourcePermissions = rolePermissions[resource];
      if (!resourcePermissions) {
        this.logger.warn(`No permissions defined for resource: ${resource} in role: ${role}`);
        return false;
      }

      const hasPermission = resourcePermissions.includes(action) || 
                           resourcePermissions.includes('any-action');

      this.logger.debug(`Permission check: ${role} -> ${resource}:${action} = ${hasPermission}`);
      
      return hasPermission;
    } catch (error) {
      this.logger.error('Error checking permission:', error);
      return false;
    }
  }

  /**
   * Check permission and throw ForbiddenException if not allowed
   */
  async requirePermission(
    role: StaffRole,
    resource: string,
    action: string,
  ): Promise<void> {
    const hasPermission = await this.checkPermission(role, resource, action);
    
    if (!hasPermission) {
      throw new ForbiddenException('Accès refusé');
    }
  }

  /**
   * Get all permissions for a role
   */
  getRolePermissions(role: StaffRole): Record<string, string[]> {
    return this.permissions[role] || {};
  }

  /**
   * Check if role can perform any action on a resource
   */
  async canPerformAnyAction(role: StaffRole, resource: string): Promise<boolean> {
    return await this.checkPermission(role, resource, 'any-action');
  }

  /**
   * Validate role hierarchy
   */
  validateRoleHierarchy(userRole: StaffRole, targetRole: StaffRole): boolean {
    const hierarchy: Partial<Record<StaffRole, number>> = {
      [StaffRole.ADMIN_LOCAL]: 4,
      [StaffRole.MEDECIN]: 3,
      [StaffRole.INFIRMIER]: 2,
      [StaffRole.SECRETAIRE]: 2,
      [StaffRole.LABO]: 2,
    };

    const userLevel = hierarchy[userRole] || 0;
    const targetLevel = hierarchy[targetRole] || 0;

    return userLevel >= targetLevel;
  }

  /**
   * Get accessible resources for a role
   */
  getAccessibleResources(role: StaffRole): string[] {
    const rolePermissions = this.permissions[role];
    if (!rolePermissions) {
      return [];
    }

    return Object.keys(rolePermissions);
  }

  /**
   * Get allowed actions for a role and resource
   */
  getAllowedActions(role: StaffRole, resource: string): string[] {
    const rolePermissions = this.permissions[role];
    if (!rolePermissions) {
      return [];
    }

    return rolePermissions[resource] || [];
  }
} 