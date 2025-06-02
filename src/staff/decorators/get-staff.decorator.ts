// 📁 src/staff/decorators/get-staff.decorator.ts
import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

export const GetStaff = createParamDecorator(
  (data, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Utilisateur désactivé');
    }
    return user;
  },
);