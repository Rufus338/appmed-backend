import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class StaffJwtAuthGuard extends AuthGuard('jwt-staff') {
  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    if (err || !user) {
      throw err || new UnauthorizedException('Token invalide ou manquant');
    }

    // CORRECTION: Vérifier que c'est bien un token de staff avec la bonne structure
    // L'objet user contient: { id: staffId, role: staffRole, userId: structureId }
    if (!user.id || !user.role || !user.userId) {
      throw new UnauthorizedException(
        'Token invalide - données staff manquantes',
      );
    }

    return user;
  }
}
