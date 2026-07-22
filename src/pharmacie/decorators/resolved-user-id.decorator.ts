import { createParamDecorator, ExecutionContext, BadRequestException } from '@nestjs/common';

/**
 * @ResolvedUserId() — Extrait le userId numérique résolu par ResolveUserIdInterceptor.
 *
 * L'interceptor résout le userId une fois par requête et l'attache à request.resolvedUserId.
 *
 * Fallbacks de l'interceptor :
 * 1. membership.structureId → legacyService.getUserIdFromStructureId()
 * 2. request.user.userId (numérique direct)
 * 3. request.userId / request.tenantId (top-level)
 */
export const ResolvedUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    if (!request.resolvedUserId) {
      throw new BadRequestException(
        'Impossible de résoudre l\'identifiant de la structure. ' +
        'Vérifiez que votre compte est correctement configuré (membership + structure).',
      );
    }
    return request.resolvedUserId;
  },
);
