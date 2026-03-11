// 📁 src/staff/jwt/jwt.strategy.staff.ts
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategyStaff extends PassportStrategy(Strategy, 'jwt-staff') {
  constructor(private configService: ConfigService) {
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

  async validate(payload: any) {
    // Mapper correctement selon la structure des tokens staff
    if (payload.type === 'staff') {
      // Token staff unifié - nouvelle structure
      return {
        sub: payload.sub, // ✅ CORRIGÉ : Toujours inclure sub pour compatibilité
        id: payload.sub, // Staff ID
        role: payload.staffRole, // Staff role
        userId: payload.structureId || payload.userId, // Structure ID (User ID)
        jti: payload.jti, // Préserver le jti pour la révocation
        type: 'staff',
      };
    } else {
      // Token utilisateur classique - ancienne structure
      return {
        sub: payload.sub, // ✅ CORRIGÉ : Toujours inclure sub pour compatibilité
        id: payload.sub, // Staff ID (cohérent avec le guard)
        role: payload.role, // Staff role
        userId: payload.userId, // User ID (structure ID)
        jti: payload.jti, // Préserver le jti pour la révocation
        type: payload.type || 'user',
      };
    }
  }
}
