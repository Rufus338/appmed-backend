import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../../user/user.service';
import { StaffService } from '../../staff/staff.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
    private readonly staffService: StaffService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is required but not configured');
    }
    
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: {
    sub: string | number; // ✅ UUID (string) pour Staff ou number pour User
    userId?: number; // ✅ ID numérique du User (structure) pour tokens Staff
    structureId?: string | number; // ✅ UUID de la structure pour tokens Staff
    membershipId?: string; // ✅ Pour tokens Staff
    email?: string;
    role?: string;
    roles?: string[]; // ✅ Pour tokens Staff
    staffRole?: string;
    type?: string;
    jti?: string;
  }): Promise<any> {
    try {
      // ✅ TOKEN STAFF : sub est un UUID (Identity.id), type='staff'
      if (payload.type === 'staff') {
        if (!payload.membershipId) {
          this.logger.warn(`Token staff sans membershipId: ${JSON.stringify(payload)}`);
          throw new UnauthorizedException('Token staff invalide: membershipId manquant');
        }

        if (!payload.userId) {
          this.logger.warn(`Token staff sans userId (ID numérique): ${JSON.stringify(payload)}`);
          throw new UnauthorizedException('Token staff invalide: userId manquant');
        }

        // ✅ Retourner les infos du token Staff
        // sub (UUID) pour affichage, userId (number) pour opérations backend
        return {
          sub: payload.sub, // ✅ UUID de l'Identity (pour affichage)
          identityId: payload.sub, // Alias pour clarté
          userId: payload.userId, // ✅ ID numérique du User/structure (pour opérations backend)
          membershipId: payload.membershipId,
          structureId: payload.structureId, // UUID de la structure (pour référence)
          roles: payload.roles || [],
          jti: payload.jti,
          type: 'staff',
        };
      }

      // ✅ TOKEN USER : sub est un number (User.id), pas de type ou type='user'
      // Vérifier que sub est un nombre (pas un UUID)
      const userId = typeof payload.sub === 'number' ? payload.sub : parseInt(String(payload.sub), 10);
      if (isNaN(userId) || String(payload.sub).includes('-')) {
        // Si c'est un UUID (contient des tirets), c'est probablement un token Staff mal formé
        this.logger.error(
          `[JwtStrategy] sub n'est pas un nombre valide (probablement UUID Staff): ${payload.sub} (type: ${typeof payload.sub})`,
        );
        throw new UnauthorizedException('Token invalide: format incorrect');
      }

      const user = await this.userService.findUserById(userId);
      if (!user || !user.isActive) {
        this.logger.warn(`Utilisateur introuvable ou inactif pour token user (userId: ${userId})`);
        throw new UnauthorizedException('Utilisateur introuvable');
      }

      return {
        sub: user.id,
        userId: user.id,
        role: user.role,
        jti: payload.jti,
        type: 'user',
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(
        `Erreur dans JwtStrategy.validate: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new UnauthorizedException('Token invalide');
    }
  }
}
