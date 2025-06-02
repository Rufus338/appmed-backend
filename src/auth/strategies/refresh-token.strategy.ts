import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../../user/user.service';

/**
 * Stratégie Passport dédiée à la validation du Refresh Token JWT.
 * Le token est extrait du header Authorization: Bearer ...
 * Il est vérifié avec le secret refresh dédié.
 */
@Injectable()
export class RefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    configService: ConfigService,
    private readonly userService: UserService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get<string>('JWT_REFRESH_SECRET'),
      passReqToCallback: false, // on ne transmet pas le req (sauf si tu veux du device info)
      ignoreExpiration: false,
    });
  }

  /**
   * Cette méthode est appelée après validation du token.
   * Elle injecte l'utilisateur dans la requête si tout est OK.
   */
  async validate(payload: any) {
    // payload: { sub, jti }
    const user = await this.userService.findUserById(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Utilisateur inconnu');
    }
    // Optionnel : tu peux déjà vérifier ici si le JTI correspond, mais
    // le faire dans le service/guard est aussi valable (ce que tu fais déjà)
    return {
      sub: user.id,
      jti: payload.jti,
      role: user.role,
    };
  }
}
