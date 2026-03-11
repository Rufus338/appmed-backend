import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';

/**
 * Guard JWT unifié
 * 
 * Remplace JwtAuthGuard, StaffGuard et autres guards d'authentification
 * Gère l'authentification unifiée pour users et staff
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt-unified') {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Vérifier si la route est marquée comme publique
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    return super.canActivate(context);
  }

  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    
    if (err || !user) {
      const ip = request.ip || 'unknown';
      const userAgent = request.get('User-Agent') || 'unknown';
      
      this.logger.warn(
        `Authentication failed - IP: ${ip}, User-Agent: ${userAgent}, Error: ${err?.message || info?.message || 'Unknown'}`,
      );
      
      throw err || new UnauthorizedException('Authentication required');
    }

    // Ajouter les informations d'authentification à la requête
    request.user = user;
    
    // Pour compatibilité avec l'ancien système
    if (user.tokenType === 'staff') {
      request.staff = user;
    }

    return user;
  }
} 