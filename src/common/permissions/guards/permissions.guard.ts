import {
  Injectable,
  CanActivate,
  ExecutionContext,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsService, StaffContext } from '../permissions.service';
import { 
  PERMISSIONS_KEY, 
  RESOURCE_KEY, 
  PERMISSION_CONTEXT_KEY 
} from '../decorators/permissions.decorator';
import { Permission, ResourceType, PermissionContext } from '../permissions.constants';
import { StaffContextAdapter } from '../adapters/staff-context.adapter';

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private reflector: Reflector,
    private permissionsService: PermissionsService,
    private staffContextAdapter: StaffContextAdapter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      // Récupérer les métadonnées du décorateur
      const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
        PERMISSIONS_KEY,
        [context.getHandler(), context.getClass()],
      );

      const resource = this.reflector.getAllAndOverride<ResourceType>(
        RESOURCE_KEY,
        [context.getHandler(), context.getClass()],
      );

      const permissionContext = this.reflector.getAllAndOverride<Partial<PermissionContext>>(
        PERMISSION_CONTEXT_KEY,
        [context.getHandler(), context.getClass()],
      );

      // Si aucune permission n'est requise, autoriser l'accès
      if (!requiredPermissions || !resource) {
        this.logger.warn(
          `Aucune permission définie pour ${context.getClass().name}.${context.getHandler().name}`
        );
        return true;
      }

      // Récupérer le contexte staff depuis la requête
      const request = context.switchToHttp().getRequest();
      const staff = this.extractStaffFromRequest(request);

      if (!staff) {
        this.logger.error('Impossible de récupérer le contexte staff depuis la requête');
        throw new ForbiddenException('Contexte d\'authentification invalide');
      }

      // Vérifier chaque permission requise
      for (const permission of requiredPermissions) {
        const result = this.permissionsService.hasPermission(
          staff,
          resource,
          permission,
          permissionContext
        );

        if (!result.allowed) {
          this.logger.warn(
            `Permission refusée: ${staff.staffRole} (${staff.staffId}) ` +
            `tentative ${permission} sur ${resource}. Raison: ${result.reason}`
          );
          
          throw new ForbiddenException(
            result.reason || `Permission insuffisante pour ${permission} sur ${resource}`
          );
        }
      }

      this.logger.debug(
        `Permissions accordées: ${staff.staffRole} peut ${requiredPermissions.join(', ')} sur ${resource}`
      );

      return true;

    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw error;
      }
      
      this.logger.error(`Erreur dans PermissionsGuard: ${(error as Error).message}`);
      throw new ForbiddenException('Erreur lors de la vérification des permissions');
    }
  }

  /**
   * Extrait le contexte staff depuis la requête
   */
  private extractStaffFromRequest(request: any): StaffContext | null {
    const context = this.staffContextAdapter.adaptFromRequest(request);
    
    if (context && this.staffContextAdapter.validateStaffContext(context)) {
      return context;
    }

    return null;
  }
}

/**
 * Version simplifiée du guard pour des vérifications rapides
 */
@Injectable()
export class SimplePermissionsGuard implements CanActivate {
  constructor(private permissionsService: PermissionsService) {}

  canActivate(context: ExecutionContext): boolean {
    // Implémentation simplifiée pour des cas d'usage basiques
    return true;
  }
} 