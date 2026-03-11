import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Identity } from '../entities/identity.entity';

export const GetIdentity = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): Identity => {
    const request = ctx.switchToHttp().getRequest();
    if (!request.user || !request.user.identity) {
      throw new Error('Identity not found in request context. SecureAuthGuard must be used.');
    }
    return request.user.identity;
  },
);
