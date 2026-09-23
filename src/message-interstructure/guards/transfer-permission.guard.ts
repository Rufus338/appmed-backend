// src/message-interstructure/guards/transfer-permission.guard.ts

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  TRANSFER_PERMISSIONS_KEY,
  TransferAction,
  TRANSFER_PERMISSIONS,
} from '../decorators/transfer-permissions.decorator';
import { StaffRole } from '../../staff/entities/membership-role.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';

@Injectable()
export class TransferPermissionGuard implements CanActivate {
  private readonly logger = new Logger(TransferPermissionGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredAction = this.reflector.getAllAndOverride<TransferAction>(
      TRANSFER_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredAction) {
      // Si pas de permission spécifiée, on autorise (pour compatibilité)
      return true;
    }

    const request = context.switchToHttp().getRequest();

    // ✅ BYPASS pour propriétaires de structure (comptes user/structure)
    if (request.user?.isOwner) {
      this.logger.log(
        '[TransferPermissionGuard] ✅ OWNER BYPASS - accès propriétaire',
      );
      return true;
    }

    // ✅ Utiliser le nouveau système : membership depuis SecureAuthGuard
    const membership: StaffMembership = request.user?.membership;

    if (!membership) {
      this.logger.warn(
        `[TransferPermissionGuard] Membership manquant pour ${request.url}`,
      );
      throw new ForbiddenException(
        'Informations du membership non disponibles',
      );
    }

    // ✅ Obtenir les rôles actifs du membership
    const activeRoles = membership.getActiveRoles();
    const userRoles = activeRoles.map((role) => role.role as StaffRole);

    // ✅ Bypass système : SUPER_ADMIN dispose de tout (cf. capabilities.ts,
    // `hasCapability`). Sans ce bypass, un SUPER_ADMIN était refusé (403) sur
    // toutes les routes de transfert inter-structures.
    if (userRoles.includes(StaffRole.SUPER_ADMIN)) {
      this.logger.log(
        '[TransferPermissionGuard] ✅ SUPER_ADMIN BYPASS - accès système total',
      );
      return true;
    }

    const allowedRoles = TRANSFER_PERMISSIONS[requiredAction];

    // ✅ Vérifier si l'utilisateur a au moins un des rôles autorisés
    const hasRequiredRole = userRoles.some((role) =>
      allowedRoles.includes(role),
    );

    if (!hasRequiredRole) {
      this.logger.warn(
        `[TransferPermissionGuard] Accès refusé - Action: ${requiredAction}, Rôles autorisés: [${allowedRoles.join(', ')}], Rôles utilisateur: [${userRoles.join(', ')}]`,
      );
      throw new ForbiddenException(
        `Action non autorisée. Rôles autorisés : ${allowedRoles.join(', ')}. Vos rôles : ${userRoles.join(', ')}`,
      );
    }

    return true;
  }
}
