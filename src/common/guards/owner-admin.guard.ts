// src/common/guards/owner-admin.guard.ts
// Réserve l'accès au propriétaire global (compte user admin), comme
// OwnerControlService.assertOwnerAccess.
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class OwnerAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    const isUserToken = user?.type === 'user';
    const isAdminUserRole =
      String(user?.role || '').toLowerCase() === 'admin';

    if (!isUserToken || !isAdminUserRole) {
      throw new ForbiddenException(
        'Accès refusé: réservé au propriétaire global (compte user admin).',
      );
    }

    return true;
  }
}
