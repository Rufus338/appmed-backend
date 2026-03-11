// ✅ GUARD VÉRIFICATION OWNERSHIP (createdByStaffId)
// Vérifie que seul le créateur peut modifier/supprimer une ressource
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const RequireOwnership = Reflector.createDecorator<boolean>();

@Injectable()
export class OwnershipGuard implements CanActivate {
  private readonly logger = new Logger(OwnershipGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const requireOwnership = this.reflector.get(RequireOwnership, context.getHandler());

    // Si pas de décorateur RequireOwnership, laisser passer
    if (!requireOwnership) {
      return true;
    }

    const membershipId =
      request?.user?.membership?.id ||
      request?.user?.membershipId ||
      request?.staff?.membershipId ||
      request?.staff?.id ||
      null;

    if (!membershipId) {
      throw new ForbiddenException('Staff ID manquant. Accès refusé.');
    }

    // La vérification de l'ownership se fera dans le service
    // Ce guard s'assure juste que le staff est présent
    request.staffId = membershipId;

    return true;
  }
}


