import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../user/user.entity';
import { StaffRole } from '../../staff/staff.entity';

export type AppRole = UserRole | StaffRole;

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AppRole[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) return false;

    // Vérification des rôles hiérarchiques
    const hasRequiredRole = requiredRoles.some((role) => {
      if (user.role === role) return true;

      // Hiérarchie des rôles staff.
      // ✅ SÉCURITÉ: ADMIN_LOCAL ne doit jamais satisfaire un rôle SUPER_ADMIN.
      if (
        user.role === StaffRole.ADMIN_LOCAL &&
        role !== StaffRole.ADMIN_GLOBAL
      )
        return true;
      if (
        user.role === StaffRole.MEDECIN &&
        this.isStaffRole(role) &&
        [StaffRole.INFIRMIER, StaffRole.SECRETAIRE].includes(role)
      )
        return true;
      if (
        user.role === StaffRole.INFIRMIER &&
        this.isStaffRole(role) &&
        [StaffRole.SECRETAIRE].includes(role)
      )
        return true;

      // Support des rôles utilisateur (jamais un admin global staff).
      if (user.role === UserRole.ADMIN && role !== StaffRole.ADMIN_GLOBAL)
        return true;

      return false;
    });

    return hasRequiredRole;
  }

  private isStaffRole(role: AppRole): role is StaffRole {
    return Object.values(StaffRole).includes(role as StaffRole);
  }
}
