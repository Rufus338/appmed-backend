import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HybridAuthGuard implements CanActivate {
  private readonly logger = new Logger(HybridAuthGuard.name);

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token manquant');
    }

    const token = authHeader.split(' ')[1];
    try {
      const jwtPayload = await this.jwtService.verifyAsync(token, {
        secret:
          this.configService.get('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
      });

      // Déterminer le type de token et configurer request.user
      if (jwtPayload.userId) {
        // Token Staff : { sub: staffId, role: staffRole, userId: structureId }
        request.user = {
          id: jwtPayload.userId, // ID de la structure (User)
          staffId: jwtPayload.sub, // ID du staff
          role: jwtPayload.role, // Rôle du staff
          type: 'staff',
        };
      } else {
        // Token User : { sub: userId, role: userRole }
        request.user = {
          id: jwtPayload.sub, // ID de l'utilisateur
          role: jwtPayload.role, // Rôle de l'utilisateur
          type: 'user',
        };
      }

      return true;
    } catch (e) {
      this.logger.error('❌ Error in HybridAuthGuard:', e);
      throw new UnauthorizedException('Token invalide');
    }
  }
}
