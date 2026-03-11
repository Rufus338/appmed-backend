// 📁 src/staff/guards/staff-unified.guard.ts
import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../staff.entity';

@Injectable()
export class UnifiedStaffGuard extends AuthGuard('staff-jwt-unified') {
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Validation JWT de base via Passport
    const canActivate = await super.canActivate(context);
    if (!canActivate) {
      return false;
    }

    const request = context.switchToHttp().getRequest();
    const staff = request.user; // Défini par la stratégie

    // Vérification des rôles requis
    const requiredRoles = this.reflector.get<StaffRole[]>(
      'staffRoles',
      context.getHandler(),
    );
    if (requiredRoles && requiredRoles.length > 0) {
      if (!requiredRoles.includes(staff.staffRole)) {
        throw new ForbiddenException(
          `Rôle ${staff.staffRole} non autorisé. Rôles requis: ${requiredRoles.join(', ')}`,
        );
      }
    }

    return true;
  }

  handleRequest(err: any, user: any, info: any) {
    if (err || !user) {
      throw (
        err ||
        new UnauthorizedException(
          'Accès refusé - authentification staff requise',
        )
      );
    }
    return user;
  }
}

// Decorator pour les rôles staff
export const StaffRoles = (...roles: StaffRole[]) => {
  return (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata('staffRoles', roles, descriptor?.value || target);
  };
};
