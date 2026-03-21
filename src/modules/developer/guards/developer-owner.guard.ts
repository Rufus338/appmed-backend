import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class DeveloperOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    const isUserToken = user?.type === 'user';
    const isAdminUserRole = String(user?.role || '').toLowerCase() === 'admin';

    if (!isUserToken || !isAdminUserRole) {
      throw new ForbiddenException(
        'Accès refusé: Developer Platform est réservée au propriétaire global.',
      );
    }

    return true;
  }
}
