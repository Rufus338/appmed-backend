import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../../staff/entities/membership-role.entity';
import { IS_PUBLIC_KEY } from '../decorators/allow-public.decorator';

/**
 * Métadonnées pour les rôles requis
 */
export const REQUIRED_ROLES = 'required_roles';
export const RequiredRoles =
  (...roles: StaffRole[]) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(REQUIRED_ROLES, roles, descriptor.value);
    } else {
      Reflect.defineMetadata(REQUIRED_ROLES, roles, target);
    }
  };

/**
 * Métadonnées pour les permissions requises
 */
export const REQUIRED_PERMISSIONS = 'required_permissions';
export const RequiredPermissions =
  (...permissions: string[]) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(
        REQUIRED_PERMISSIONS,
        permissions,
        descriptor.value,
      );
    } else {
      Reflect.defineMetadata(REQUIRED_PERMISSIONS, permissions, target);
    }
  };

/**
 * Métadonnées pour niveau hiérarchique minimum
 */
export const MIN_HIERARCHY_LEVEL = 'min_hierarchy_level';
export const MinHierarchyLevel =
  (level: number) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(MIN_HIERARCHY_LEVEL, level, descriptor.value);
    } else {
      Reflect.defineMetadata(MIN_HIERARCHY_LEVEL, level, target);
    }
  };

/**
 * 👔 RoleBasedGuard - Guard basé sur les rôles et permissions
 *
 * OBJECTIFS:
 * - Vérification fine des rôles et permissions
 * - Support hiérarchie des rôles
 * - Validation temporalité des rôles
 * - Audit des accès refusés
 * - Compatibilité avec SecureAuthGuard
 *
 * USAGE:
 * @UseGuards(SecureAuthGuard, RoleBasedGuard)
 * @RequiredRoles(StaffRole.MEDECIN_SIMPLE, StaffRole.MEDECIN_CHEF_SERVICE)
 * @RequiredPermissions('VIEW_PATIENTS', 'CREATE_PRESCRIPTIONS')
 * @MinHierarchyLevel(5)
 * async prescribeMedication() { ... }
 *
 * RÈGLES:
 * - Doit être utilisé APRÈS SecureAuthGuard
 * - Vérifie rôles actifs uniquement
 * - Support OR logic pour rôles multiples
 * - Support AND logic pour permissions multiples
 * - Hiérarchie peut override les rôles spécifiques
 */
@Injectable()
export class RoleBasedGuard implements CanActivate {
  private readonly logger = new Logger(RoleBasedGuard.name);

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(
        `[RoleBasedGuard] ✅ PUBLIC ENDPOINT BYPASS - URL: ${request.url}`,
      );
      return true;
    }

    // Vérifier que SecureAuthGuard a été exécuté
    if (!request.user || !request.user.membership) {
      throw new ForbiddenException(
        'Contexte utilisateur manquant - SecureAuthGuard requis',
      );
    }

    // ✅ BYPASS pour propriétaires de structure (comptes user/structure)
    if (request.user?.isOwner) {
      this.logger.log('[RoleBasedGuard] ✅ OWNER BYPASS - accès propriétaire');
      return true;
    }

    const { membership } = request.user;
    try {
      // Debug: lister les rôles actifs au début de la vérification
      if (membership && typeof membership.getActiveRoles === 'function') {
        const active = membership.getActiveRoles().map((r: any) => r.role);
        this.logger.debug(
          `[RoleBasedGuard] Active roles for ${membership.id}: ${active.join(', ')}`,
        );
      } else {
        this.logger.debug(
          `[RoleBasedGuard] No getActiveRoles() on membership ${membership?.id}`,
        );
      }
    } catch (dbgErr) {
      this.logger.warn(
        `[RoleBasedGuard] Failed to read active roles for membership ${membership?.id}: ${dbgErr instanceof Error ? dbgErr.message : String(dbgErr)}`,
      );
    }

    try {
      // 1. Vérifier rôles requis
      const requiredRoles = this.getRequiredRoles(handler, controllerClass);
      if (requiredRoles.length > 0) {
        const hasRequiredRole = this.checkRequiredRoles(
          membership,
          requiredRoles,
        );
        if (!hasRequiredRole) {
          throw new ForbiddenException(
            `Rôle requis: ${requiredRoles.join(' ou ')}`,
          );
        }
      }

      // 2. Vérifier permissions requises
      const requiredPermissions = this.getRequiredPermissions(
        handler,
        controllerClass,
      );
      if (requiredPermissions.length > 0) {
        const hasRequiredPermissions = await this.checkRequiredPermissions(
          membership,
          requiredPermissions,
        );
        if (!hasRequiredPermissions) {
          throw new ForbiddenException(
            `Permissions requises: ${requiredPermissions.join(', ')}`,
          );
        }
      }

      // 3. Vérifier niveau hiérarchique minimum
      const minHierarchyLevel = this.getMinHierarchyLevel(
        handler,
        controllerClass,
      );
      if (minHierarchyLevel > 0) {
        const hasRequiredLevel = this.checkHierarchyLevel(
          membership,
          minHierarchyLevel,
        );
        if (!hasRequiredLevel) {
          throw new ForbiddenException(
            `Niveau hiérarchique insuffisant (requis: ${minHierarchyLevel})`,
          );
        }
      }

      return true;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      // Ajout du diagnostic des rôles actifs lors d'un refus d'accès
      let activeRolesDesc = '';
      try {
        const active = membership.getActiveRoles
          ? membership.getActiveRoles().map((r: any) => r.role)
          : [];
        activeRolesDesc = active.join(', ');
      } catch (e) {
        activeRolesDesc = 'unable to read roles';
      }
      this.logger.warn(
        `Role-based access denied for membership ${membership.id}: ${reason} | activeRoles: ${activeRolesDesc}`,
      );
      throw error;
    }
  }

  /**
   * 🔍 EXTRACTION MÉTADONNÉES
   */
  private getRequiredRoles(
    handler: Function,
    controllerClass: Function,
  ): StaffRole[] {
    return (
      this.reflector.get<StaffRole[]>(REQUIRED_ROLES, handler) ||
      this.reflector.get<StaffRole[]>(REQUIRED_ROLES, controllerClass) ||
      []
    );
  }

  private getRequiredPermissions(
    handler: Function,
    controllerClass: Function,
  ): string[] {
    return (
      this.reflector.get<string[]>(REQUIRED_PERMISSIONS, handler) ||
      this.reflector.get<string[]>(REQUIRED_PERMISSIONS, controllerClass) ||
      []
    );
  }

  private getMinHierarchyLevel(
    handler: Function,
    controllerClass: Function,
  ): number {
    return (
      this.reflector.get<number>(MIN_HIERARCHY_LEVEL, handler) ||
      this.reflector.get<number>(MIN_HIERARCHY_LEVEL, controllerClass) ||
      0
    );
  }

  /**
   * ✅ VÉRIFICATIONS DE RÔLES
   */
  private checkRequiredRoles(
    membership: any,
    requiredRoles: StaffRole[],
  ): boolean {
    const activeRoles = membership.getActiveRoles();
    const userRoles = activeRoles.map((role: any) => role.role);

    // OR logic: l'utilisateur doit avoir AU MOINS UN des rôles requis
    return requiredRoles.some((requiredRole) =>
      userRoles.includes(requiredRole),
    );
  }

  private async checkRequiredPermissions(
    membership: any,
    requiredPermissions: string[],
  ): Promise<boolean> {
    const activeRoles = membership.getActiveRoles();
    const userPermissions = activeRoles.flatMap((role: any) =>
      role.getBasePermissions(),
    );

    // AND logic: l'utilisateur doit avoir TOUTES les permissions requises
    return requiredPermissions.every((permission) =>
      userPermissions.includes(permission),
    );
  }

  private checkHierarchyLevel(membership: any, minLevel: number): boolean {
    const maxLevel = membership.getMaxAuthorizationLevel();
    return maxLevel >= minLevel;
  }
}
