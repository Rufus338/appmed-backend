import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Staff } from '../staff.entity';

export const CurrentStaff = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): Staff => {
    const request = ctx.switchToHttp().getRequest();
    // Prioriser request.staff (objet Staff complet) sur request.user
    const staff = request.staff || request.user;
    
    // Si request.user n'a pas de propriété id mais a sub ou staffId, créer un objet compatible
    if (staff && !staff.id && (staff.sub || staff.staffId)) {
      return {
        ...staff,
        id: staff.sub || staff.staffId,
      } as Staff;
    }
    
    return staff;
  },
);
