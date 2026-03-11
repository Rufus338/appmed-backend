import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface StaffContext {
  staffId: number;
  staffRole: string;
  structureId: number;
  email: string;
  nom: string;
  structure: {
    id: number;
    name?: string;
    email: string;
  };
}

/**
 * Decorator unifié pour récupérer les informations du staff connecté
 * Utilise la structure cohérente définie par UnifiedStaffJwtStrategy
 */
export const GetStaffUnified = createParamDecorator(
  (
    data: keyof StaffContext | undefined,
    ctx: ExecutionContext,
  ): StaffContext | any => {
    const request = ctx.switchToHttp().getRequest();
    const staff: StaffContext = request.user;

    if (!staff) {
      throw new Error(
        'Staff context not found - ensure UnifiedStaffGuard is applied',
      );
    }

    // Si un champ spécifique est demandé
    if (data) {
      return staff[data];
    }

    // Retourner tout le contexte staff
    return staff;
  },
);

// Decorators spécialisés pour un accès facile
export const GetStaffId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.staffId;
  },
);

export const GetStructureId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.structureId;
  },
);

export const GetStaffRole = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.staffRole;
  },
);
