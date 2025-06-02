// src/auth/auth.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

import { UserService } from '../user/user.service';
import { HashService } from '../security/hash.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { User } from '../user/user.entity';
import { AppLogger } from '../common/logger/logger.service'; // <-- Ajoute cet import
import { UserRole } from '../user/user.entity';
import { TwoFactorAuthService } from './2fa/2fa.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly hashService: HashService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger, // <-- Injecte le logger ici
    private readonly twoFactorAuthService: TwoFactorAuthService,
  ) {}

  async signup(dto: CreateUserDto) {
    this.logger.log(`Nouvelle inscription: ${dto.email}`); // Exemple d'utilisation
    return this.userService.create(dto);
  }

  async validateUser(email: string, pass: string): Promise<User> {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      this.logger.warn(`Tentative de connexion avec email inconnu: ${email}`);
      throw new UnauthorizedException('Utilisateur introuvable');
    }
    const ok = await this.hashService.compare(pass, user.hashedPassword);
    if (!ok) {
      this.logger.warn(`Mot de passe invalide pour: ${email}`);
      throw new UnauthorizedException('Mot de passe invalide');
    }
    return user;
  }
  private async issueTokens(
    user: User,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');
    const refreshExpiresIn = this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );

    // Rotate JTI
    const newJti = uuidv4();
    const accessPayload = { sub: user.id, role: user.role as UserRole, jti: newJti };
    const refreshPayload = { sub: user.id, jti: newJti };

    const accessToken = this.jwtService.sign(accessPayload);
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: refreshSecret,
      expiresIn: refreshExpiresIn,
    });

    // Persist rotation: move old JTI to revoked list, update current JTI
    const oldJti = user.currentRefreshTokenJti;
    user.revokedRefreshTokenJtis = [
      ...(user.revokedRefreshTokenJtis || []),
      oldJti,
    ].filter((jti): jti is string => typeof jti === 'string');
    user.currentRefreshTokenJti = newJti;

    // Persist user changes via UserService
    await this.userService.updateRefreshTokens(user.id, {
      currentRefreshTokenJti: user.currentRefreshTokenJti,
      revokedRefreshTokenJtis: user.revokedRefreshTokenJtis,
    });

    return { accessToken, refreshToken };
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);

    if (!user.isActive || user.isDeleted) {
      this.logger.warn(`Tentative de connexion pour un utilisateur inactif/supprimé: ${dto.email}`);
      throw new UnauthorizedException('Compte utilisateur inactif ou supprimé.');
    }

    if (user.isTwoFactorEnabled) {
      return { twoFactorRequired: true, userId: user.id };
    }

    return this.issueTokens(user);
  }

  async loginWith2fa(userId: number, twoFactorCode: string) {
    this.logger.log(`Tentative de connexion 2FA pour l'utilisateur ID: ${userId}`);
    const user = await this.userService.findUserById(userId);

    if (!user || !user.isActive || user.isDeleted) {
      this.logger.warn(`Utilisateur inactif/supprimé ou introuvable lors de la connexion 2FA: ${userId}`);
      throw new UnauthorizedException('Compte utilisateur invalide ou non trouvé.');
    }

    if (!user.isTwoFactorEnabled || !user.twoFactorSecret) {
      this.logger.warn(`2FA non activé ou secret manquant pour l'utilisateur: ${userId}`);
      throw new UnauthorizedException('Authentification à deux facteurs non configurée pour cet utilisateur.');
    }

    const isCodeValid = this.twoFactorAuthService.verifyCode(
      user.twoFactorSecret,
      twoFactorCode,
    );

    if (!isCodeValid) {
      this.logger.warn(`Code 2FA invalide pour l'utilisateur: ${userId}`);
      throw new UnauthorizedException('Code 2FA invalide ou expiré.');
    }

    this.logger.log(`Connexion 2FA réussie pour l'utilisateur: ${userId}`);
    return this.issueTokens(user);
  }

  async refresh(payload: { sub: number; jti: string }) {
    const { sub: userId, jti } = payload;
    const user = await this.userService.findUserById(userId);
    if (user.currentRefreshTokenJti !== jti) {
      throw new UnauthorizedException('Refresh token invalide');
    }
    return this.issueTokens(user);
  }

  async revoke(userId: number, jti: string) {
    const user = await this.userService.findUserById(userId);
    user.revokedRefreshTokenJtis = [
      ...(user.revokedRefreshTokenJtis || []),
      jti,
    ];
    await this.userService.updateRefreshTokens(user.id, {
      revokedRefreshTokenJtis: user.revokedRefreshTokenJtis,
    });
    return { revoked: true };
  }
}
