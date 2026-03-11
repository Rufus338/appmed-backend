import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService as UnifiedAuthService } from '../auth.service.unified';
import type { JwtPayload } from '../auth.service.unified';

/**
 * Stratégie JWT unifiée
 * 
 * Gère l'authentification pour users et staff avec un seul point d'entrée
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt-unified') {
  constructor(
    private readonly authService: UnifiedAuthService,
    private readonly configService: ConfigService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is required but not configured');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: JwtPayload) {
    const entity = await this.authService.validateToken(payload);
    
    if (!entity) {
      throw new UnauthorizedException('Invalid token');
    }

    // Retourner l'objet utilisateur/staff avec les infos du payload
    return {
      ...entity,
      tokenType: payload.type,
      staffId: payload.staffId,
      staffRole: payload.staffRole,
    };
  }
} 