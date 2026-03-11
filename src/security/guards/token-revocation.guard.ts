// src/security/token-revocation.guard.ts
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
// Update the path below if user.service.ts is located elsewhere, for example:
import { UserService } from '../../user/user.service';

@Injectable()
export class TokenRevocationGuard implements CanActivate {
  private readonly logger = new Logger(TokenRevocationGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly userService: UserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ user?: any }>();
    const user = req.user;

    // Si pas d'utilisateur authentifié, on laisse passer (endpoints publics)
    if (!user) {
      return true;
    }

    // Si utilisateur authentifié mais token invalide
    if (!user.sub || !user.jti) {
      throw new UnauthorizedException('Token invalide');
    }

    // Vérifier si le token est révoqué
    const isRevoked = await this.userService.isTokenRevoked(
      user.sub,
      user.jti,
    );
    if (isRevoked) {
      this.logger.warn(`Rejet du JWT jti=${user.jti} pour user=${user.sub}`);
      throw new UnauthorizedException('Token révoqué');
    }
    return true;
  }
}
