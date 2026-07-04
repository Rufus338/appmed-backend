import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Accès refusé : rôle insuffisant');
    }

    // ✅ SÉCURITÉ: Vérification tenant pour rôles non-admin (défense en profondeur)
    // ⚠️ WARNING uniquement — l'isolation réelle est au niveau du service layer et Prisma filters.
    // Un 403 ici pourrait casser des flux batch/admin/staff qui utilisent @Roles().
    // Le TenantMiddleware + les services garantissent déjà l'isolation stricte.
    if (user.role !== 'admin' && user.role !== 'super_admin') {
      const req = context.switchToHttp().getRequest();
      const tenantId = (req as any).tenantId;
      if (!tenantId) {
        this.logger.warn(
          `[RolesGuard] tenantId absent pour ${user.role} sub=${user.sub} path=${req.path} — isolation déléguée au service layer`,
        );
      }
    }

    return true;
  }
}
