import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';

/**
 * ResolveUserIdInterceptor — Résout le userId numérique une fois par requête.
 *
 * Stratégie de fallback (essaye dans l'ordre, passe au suivant si échec) :
 * 1. request.user.membership.structureId → legacyService.getUserIdFromStructureId()
 * 2. request.user.userId (numérique direct, défini par SecureAuthGuard pour les owners)
 * 3. request.userId / request.tenantId (défini par TenantIsolationGuard/PharmacyGuard)
 *
 * Usage :
 * @UseInterceptors(ResolveUserIdInterceptor)
 * @Controller('pharmacie/...')
 */
@Injectable()
export class ResolveUserIdInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ResolveUserIdInterceptor.name);

  constructor(private readonly legacyService: LegacyCompatibilityService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();

    // 1. Via membership.structureId (UUID → numeric ID) — même approche que consultation.controller
    if (!request.resolvedUserId && request.user?.membership?.structureId) {
      try {
        request.resolvedUserId =
          await this.legacyService.getUserIdFromStructureId(
            request.user.membership.structureId,
          );
        this.logger.debug(`userId résolu via membership.structureId: ${request.resolvedUserId}`);
      } catch (err) {
        this.logger.warn(
          `Échec résolution via structureId ${request.user.membership.structureId}: ${(err as Error).message}`,
        );
      }
    }

    // 2. Via request.user.userId (numérique direct)
    if (!request.resolvedUserId && request.user?.userId) {
      request.resolvedUserId = request.user.userId;
      this.logger.debug(`userId résolu via request.user.userId: ${request.resolvedUserId}`);
    }

    // 3. Via request.userId / request.tenantId (top-level, défini par PharmacyGuard/TenantIsolationGuard)
    if (!request.resolvedUserId && typeof request.userId === 'number') {
      request.resolvedUserId = request.userId;
      this.logger.debug(`userId résolu via request.userId: ${request.resolvedUserId}`);
    }

    if (!request.resolvedUserId && typeof request.tenantId === 'number') {
      request.resolvedUserId = request.tenantId;
      this.logger.debug(`userId résolu via request.tenantId: ${request.resolvedUserId}`);
    }

    // Si toujours pas résolu, ne pas crasher — le décorateur @ResolvedUserId() donnera
    // un message d'erreur clair au lieu d'un 500 muet
    if (!request.resolvedUserId) {
      this.logger.error(
        `[ResolveUserIdInterceptor] Impossible de résoudre userId. ` +
        `structureId=${request.user?.membership?.structureId || 'none'}, ` +
        `user.userId=${request.user?.userId || 'none'}, ` +
        `request.userId=${request.userId || 'none'}, ` +
        `request.tenantId=${request.tenantId || 'none'}`,
      );
    }

    return next.handle();
  }
}
