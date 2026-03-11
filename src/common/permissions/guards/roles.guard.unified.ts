import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UnifiedRole, RoleUtils } from '../../enums/roles.unified';
import { PermissionsService } from '../permissions.service.unified';

// Décorateur pour définir les rôles requis
export const Roles = (...roles: UnifiedRole[]) => {
  const SetMetadata = require('@nestjs/common').SetMetadata;
  return SetMetadata('roles', roles);
};

// Décorateur pour définir les permissions requises
export const RequirePermissions = (...permissions: string[]) => {
  const SetMetadata = require('@nestjs/common').SetMetadata;
  return SetMetadata('permissions', permissions);
};

// Décorateur pour permettre l'accès aux propres données uniquement
export const SelfOnly = () => {
  const SetMetadata = require('@nestjs/common').SetMetadata;
  return SetMetadata('selfOnly', true);
};

/**
 * Guard unifié pour la vérification des rôles et permissions
 * 
 * Fonctionnalités :
 * - Vérification des rôles via @Roles()
 * - Vérification des permissions via @RequirePermissions()
 * - Accès aux propres données via @SelfOnly()
 * - Logging automatique des tentatives d'accès
 * - Support de la hiérarchie des rôles
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(
    private reflector: Reflector,
    private permissionsService: PermissionsService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      this.logger.warn('Tentative d\'accès sans utilisateur authentifié');
      throw new ForbiddenException('Utilisateur non authentifié');
    }

    // Récupérer les métadonnées de rôles et permissions
    const requiredRoles = this.reflector.get<UnifiedRole[]>('roles', context.getHandler()) ||
                          this.reflector.get<UnifiedRole[]>('roles', context.getClass());

    const requiredPermissions = this.reflector.get<string[]>('permissions', context.getHandler()) ||
                               this.reflector.get<string[]>('permissions', context.getClass());

    const selfOnly = this.reflector.get<boolean>('selfOnly', context.getHandler()) ||
                     this.reflector.get<boolean>('selfOnly', context.getClass());

    // Si aucune contrainte définie, accès autorisé
    if (!requiredRoles && !requiredPermissions && !selfOnly) {
      return true;
    }

    const userRole = user.role as UnifiedRole;
    const userId = user.id;

    try {
      // Vérification des rôles
      if (requiredRoles && !this.checkRoles(userRole, requiredRoles)) {
        this.logAccess(userId, userRole, 'ROLE_CHECK', false, { requiredRoles });
        throw new ForbiddenException(
          `Rôle insuffisant. Requis: ${requiredRoles.join(', ')}, Actuel: ${userRole}`
        );
      }

      // Vérification des permissions
      if (requiredPermissions && !this.checkPermissions(userRole, requiredPermissions)) {
        this.logAccess(userId, userRole, 'PERMISSION_CHECK', false, { requiredPermissions });
        throw new ForbiddenException(
          `Permissions insuffisantes. Requis: ${requiredPermissions.join(', ')}`
        );
      }

      // Vérification d'accès aux propres données
      if (selfOnly && !this.checkSelfAccess(request, userId)) {
        this.logAccess(userId, userRole, 'SELF_ACCESS', false);
        throw new ForbiddenException('Accès autorisé uniquement à vos propres données');
      }

      // Accès accordé
      this.logAccess(userId, userRole, 'ACCESS_GRANTED', true, {
        requiredRoles,
        requiredPermissions,
        selfOnly
      });

      return true;

    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw error;
      }
      
      this.logger.error(`Erreur lors de la vérification des rôles: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw new ForbiddenException('Erreur de vérification des autorisations');
    }
  }

  /**
   * Vérifier si l'utilisateur a un des rôles requis
   */
  private checkRoles(userRole: UnifiedRole, requiredRoles: UnifiedRole[]): boolean {
    // Vérification directe
    if (requiredRoles.includes(userRole)) {
      return true;
    }

    // Vérification hiérarchique : un rôle supérieur peut accéder aux fonctions des rôles inférieurs
    const userLevel = RoleUtils.getRoleLevel(userRole);
    
    for (const requiredRole of requiredRoles) {
      const requiredLevel = RoleUtils.getRoleLevel(requiredRole);
      if (userLevel > requiredLevel) {
        this.logger.debug(
          `Accès hiérarchique accordé: ${userRole} (niveau ${userLevel}) > ${requiredRole} (niveau ${requiredLevel})`
        );
        return true;
      }
    }

    return false;
  }

  /**
   * Vérifier si l'utilisateur a les permissions requises
   */
  private checkPermissions(userRole: UnifiedRole, requiredPermissions: string[]): boolean {
    return requiredPermissions.every(permission => {
      const hasPermission = this.permissionsService.hasPermission(userRole, permission as any);
      
      if (!hasPermission) {
        this.logger.debug(`Permission manquante: ${permission} pour le rôle ${userRole}`);
      }
      
      return hasPermission;
    });
  }

  /**
   * Vérifier l'accès aux propres données
   */
  private checkSelfAccess(request: any, userId: number): boolean {
    // Récupérer l'ID cible depuis les paramètres ou le body
    const targetUserId = request.params?.userId || 
                        request.params?.id || 
                        request.body?.userId ||
                        request.query?.userId;

    if (!targetUserId) {
      // Si aucun ID cible spécifié, considérer que l'accès est autorisé
      return true;
    }

    return parseInt(targetUserId) === userId;
  }

  /**
   * Logger les tentatives d'accès
   */
  private logAccess(
    userId: number,
    userRole: UnifiedRole,
    action: string,
    success: boolean,
    metadata?: any
  ): void {
    const logData = {
      userId,
      userRole,
      action,
      success,
      timestamp: new Date().toISOString(),
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    };

    if (success) {
      this.logger.log(`Accès autorisé: ${JSON.stringify(logData)}`);
    } else {
      this.logger.warn(`Accès refusé: ${JSON.stringify(logData)}`);
    }
  }
}

// Décorateurs additionnels pour des cas d'usage spécifiques

/**
 * Décorateur pour les endpoints médicaux (MEDECIN, INFIRMIER, ADMIN_LOCAL, ADMIN)
 */
export const MedicalAccess = () => {
  return Roles(UnifiedRole.MEDECIN, UnifiedRole.INFIRMIER, UnifiedRole.ADMIN_LOCAL, UnifiedRole.ADMIN);
};

/**
 * Décorateur pour les endpoints administratifs (ADMIN_LOCAL, ADMIN)
 */
export const AdminAccess = () => {
  return Roles(UnifiedRole.ADMIN_LOCAL, UnifiedRole.ADMIN);
};

/**
 * Décorateur pour les endpoints de prescription (MEDECIN uniquement)
 */
export const PrescriptionAccess = () => {
  return Roles(UnifiedRole.MEDECIN);
};

/**
 * Décorateur pour les endpoints du personnel (tous sauf USER)
 */
export const StaffAccess = () => {
  return Roles(
    UnifiedRole.MEDECIN,
    UnifiedRole.INFIRMIER,
    UnifiedRole.SECRETAIRE,
    UnifiedRole.LABO,
    UnifiedRole.ADMIN_LOCAL,
    UnifiedRole.ADMIN
  );
};

/**
 * Décorateur pour les endpoints de laboratoire
 */
export const LabAccess = () => {
  return Roles(UnifiedRole.LABO, UnifiedRole.MEDECIN, UnifiedRole.ADMIN_LOCAL, UnifiedRole.ADMIN);
}; 