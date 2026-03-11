// 📁 src/staff/decorators/get-staff.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const GetStaff = createParamDecorator(
  (data: string, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    const staff = request.staff;

    if (!staff) {
      throw new Error('Staff information not found in request');
    }

    // Si un champ spécifique est demandé
    if (data) {
      switch (data) {
        case 'userId':
          // Pour les tokens staff, userId est dans request.user.userId
          // Pour les tokens user, userId est dans request.user.userId
          return user.userId || user.staffId; // Fallback pour compatibilité
        case 'id':
          return staff.id;
        case 'role':
          return staff.role;
        default:
          return staff[data];
      }
    }

    // Retourner l'objet staff complet avec les informations utilisateur
    return {
      id: staff.id,
      role: staff.role,
      userId: user.userId || staff.user?.id, // ID de la structure
      user: staff.user || { id: user.userId },
      ...staff,
    };
  },
);
