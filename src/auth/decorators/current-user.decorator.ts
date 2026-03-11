import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    
    // Si on a un staff avec un utilisateur, on retourne l'utilisateur
    if (request.user && request.user.userId) {
      return {
        id: request.user.userId,
        email: request.user.email,
        role: request.user.role
      };
    }
    
    // Sinon on retourne l'utilisateur direct
    return request.user;
  },
); 