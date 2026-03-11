import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { StaffMembership } from '../entities/staff-membership.entity';

export const GetMembership = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): StaffMembership | undefined => {
    const request = ctx.switchToHttp().getRequest();
    // ✅ Return undefined if no membership (for public endpoints)
    if (!request.user || !request.user.membership) {
      return undefined;
    }
    return request.user.membership;
  },
);
