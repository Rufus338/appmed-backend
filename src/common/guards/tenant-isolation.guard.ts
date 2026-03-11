// ✅ GUARD MULTI-TENANT RENFORCÉ
// Vérifie que toutes les requêtes sont isolées par userId (tenant)
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../security/decorators/allow-public.decorator';

@Injectable()
export class TenantIsolationGuard implements CanActivate {
  private readonly logger = new Logger(TenantIsolationGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(`[TenantIsolationGuard] ✅ PUBLIC ENDPOINT BYPASS`);
      return true;
    }

    const staff = request.staff;
    const user = request.user;

    // Si pas de staff ni user, laisser passer (authentification gérée ailleurs)
    if (!staff && !user) {
      return true;
    }

    // Extraire tenantId
    const tenantId = staff?.user?.id || user?.userId || user?.sub;

    if (!tenantId) {
      this.logger.warn('Tenant ID missing in request', {
        path: request.path,
        method: request.method,
      });
      throw new ForbiddenException('Tenant ID manquant. Accès refusé.');
    }

    // Attacher tenantId à la requête pour utilisation dans les services
    request.tenantId = tenantId;
    request.userId = tenantId; // Alias pour compatibilité

    return true;
  }
}
