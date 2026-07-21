import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';

/**
 * ResolveUserIdInterceptor — Résout le userId numérique une fois par requête.
 *
 * Problème résolu : 30+ appels dupliqués à legacyService.getUserIdFromStructureId()
 * dans 7 contrôleurs du module Pharmacie.
 *
 * L'interceptor attache `request.resolvedUserId` avant que le contrôleur
 * ne soit appelé. Le contrôleur lit cette valeur sans appeler legacyService.
 *
 * Usage :
 * @UseInterceptors(ResolveUserIdInterceptor)
 * @Controller('pharmacie/lots')
 *
 * Puis dans le contrôleur :
 * const userId = request.resolvedUserId;
 */
@Injectable()
export class ResolveUserIdInterceptor implements NestInterceptor {
  constructor(private readonly legacyService: LegacyCompatibilityService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();

    // Résoudre userId une seule fois
    if (!request.resolvedUserId && request.user?.membership?.structureId) {
      request.resolvedUserId =
        await this.legacyService.getUserIdFromStructureId(
          request.user.membership.structureId,
        );
    }

    // Fallback: utiliser request.user.userId (déjà présent pour les owners)
    if (!request.resolvedUserId && request.user?.userId) {
      request.resolvedUserId = request.user.userId;
    }

    return next.handle();
  }
}
