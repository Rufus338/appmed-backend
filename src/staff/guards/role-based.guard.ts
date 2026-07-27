/**
 * 📋 src/staff/guards/role-based.guard.ts
 *
 * Guard pour l'autorisation basée sur les rôles (RBAC).
 *
 * ✅ OBJECTIF :
 * - Vérifier que l'utilisateur a les rôles requis pour accéder à une ressource
 * - Utiliser les groupes de rôles centralisés pour une gestion cohérente
 * - Appliquer les décorateurs @RequiredRoles() sur les endpoints
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../entities/membership-role.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import { IS_PUBLIC_KEY } from '../../security/decorators/allow-public.decorator';

@Injectable()
export class RoleBasedGuard implements CanActivate {
  private readonly logger = new Logger(RoleBasedGuard.name);

  constructor(private reflector: Reflector) {}

  /**
   * Vérifier si l'utilisateur a les rôles requis pour accéder à la ressource.
   *
   * @param context - Contexte d'exécution
   * @returns boolean - true si accès autorisé, false sinon
   */
  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(`[RoleBasedGuard] ✅ PUBLIC ENDPOINT BYPASS`);
      return true;
    }

    // Récupérer les rôles requis depuis le décorateur @RequiredRoles()
    const requiredRoles = this.reflector.get<StaffRole[]>(
      'roles',
      context.getHandler(),
    );

    // Si aucun rôle n'est requis, accès autorisé
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    // Récupérer l'utilisateur depuis la requête
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Vérifier que l'utilisateur est authentifié et a un membership
    if (!user || !user.membership) {
      throw new ForbiddenException(
        'Accès refusé - Utilisateur non authentifié',
      );
    }

    const membership: StaffMembership = user.membership;

    // Récupérer les rôles actifs de l'utilisateur
    const userRoles = membership
      .getActiveRoles()
      .map((roleObj) => roleObj.role);

    // ✅ SUPER_ADMIN bypass — accès complet à toutes les ressources
    if (userRoles.includes(StaffRole.SUPER_ADMIN)) {
      this.logger.log(`[RoleBasedGuard] ✅ SUPER_ADMIN BYPASS`);
      return true;
    }

    // Vérifier si l'utilisateur a au moins un des rôles requis
    const hasRequiredRole = userRoles.some((role) =>
      requiredRoles.includes(role),
    );

    if (!hasRequiredRole) {
      throw new ForbiddenException(
        `Accès refusé - Rôle requis: ${requiredRoles.join(
          ', ',
        )}, Rôle utilisateur: ${userRoles.join(', ')}`,
      );
    }

    return true;
  }
}
