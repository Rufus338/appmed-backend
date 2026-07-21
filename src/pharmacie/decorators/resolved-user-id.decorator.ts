import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * @ResolvedUserId() — Extrait le userId numérique résolu par ResolveUserIdInterceptor.
 *
 * L'interceptor résout le userId une fois par requête (depuis membership.structureId)
 * et l'attache à request.resolvedUserId. Ce décorateur le lit.
 *
 * Usage :
 * async getLots(@ResolvedUserId() userId: number) {
 *   return this.lotService.getLots(userId);
 * }
 */
export const ResolvedUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    if (!request.resolvedUserId) {
      throw new Error(
        'resolvedUserId non disponible. Assurez-vous que ResolveUserIdInterceptor est appliqué.',
      );
    }
    return request.resolvedUserId;
  },
);
