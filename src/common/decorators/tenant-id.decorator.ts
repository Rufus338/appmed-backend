// 📁 src/common/decorators/tenant-id.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Décorateur pour récupérer le tenantId (userId) de la requête
 * 
 * Usage:
 * async findOne(
 *   @Param('id') id: number,
 *   @TenantId() tenantId: number,
 *   @GetStaff() staff: Staff,
 * ) {
 *   // tenantId est garanti d'être le userId du staff connecté
 * }
 */
export const TenantId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    const staff = request.staff;
    const user = request.user;

    const tenantId = staff?.user?.id || staff?.userId || user?.userId || user?.sub;

    if (!tenantId) {
      throw new Error('TenantId non disponible dans la requête');
    }

    return tenantId;
  },
);

