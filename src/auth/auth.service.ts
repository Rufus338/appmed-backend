// src/auth/auth.service.ts
import {
  Injectable,
  UnauthorizedException,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

import { UserService } from '../user/user.service';
import { HashService } from '../security/hash.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { User, ApprovalStatus } from '../user/user.entity';
import { AppLogger } from '../common/logger/logger.service'; // <-- Ajoute cet import
import { UserRole } from '../user/user.entity';
import { TwoFactorAuthService } from './2fa/2fa.service';
import { EmailService } from '../email/email.service';
import { NotificationService } from '../notification/notification.service';
import { AuditService } from '../audit/audit.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly hashService: HashService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger,
    private readonly twoFactorAuthService: TwoFactorAuthService,
    private readonly emailService: EmailService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService, // Optionnel pour éviter erreurs circulaires
    @Optional()
    @Inject(forwardRef(() => AuditService))
    private readonly auditService?: AuditService, // Optionnel
  ) {}

  async signup(dto: CreateUserDto) {
    this.logger.log(`Nouvelle inscription: ${dto.email}`);
    const user = await this.userService.create(dto);

    // ✅ PHASE 2: Ne plus envoyer l'email de vérification immédiatement.
    // L'email ne sera envoyé qu'après approbation par un admin.
    this.logger.log(
      `Compte créé en attente d'approbation pour ${user.email}. Email de vérification différé.`,
    );

    // ✅ Notification : Compte créé en attente
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: user.id,
          type: NotificationType.ACCOUNT_CREATED,
          priority: NotificationPriority.HIGH,
          title: 'Compte créé avec succès',
          message:
            'Votre compte MediQora a été créé et est en attente de validation par notre équipe. Vous recevrez un email de vérification une fois votre compte approuvé.',
          data: { email: user.email, approvalStatus: user.approvalStatus },
        });
      } catch (notifError) {
        const errorMessage =
          notifError instanceof Error ? notifError.message : String(notifError);
        this.logger.error(
          `Erreur création notification signup: ${errorMessage}`,
        );
      }
    }

    // ✅ Audit log : Inscription
    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          userId: user.id,
          action: AuditAction.CREATE,
          resourceType: AuditResourceType.USER,
          resourceId: user.id,
          endpoint: '/auth/signup',
          httpMethod: 'POST',
          success: true,
          metadata: { email: dto.email, username: dto.username },
        });
      } catch (auditError) {
        const errorMessage =
          auditError instanceof Error ? auditError.message : String(auditError);
        this.logger.error(`Erreur audit log signup: ${errorMessage}`);
      }
    }

    return user;
  }

  async validateUser(email: string, pass: string): Promise<User> {
    const normalizedEmail = email?.toLowerCase().trim();
    const user = await this.userService.findByEmail(normalizedEmail);
    if (!user) {
      this.logger.warn(
        `Tentative de connexion avec email inconnu: ${normalizedEmail || email}`,
      );
      // ✅ SÉCURITÉ: Message générique pour empêcher l'énumération de comptes
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    let ok = false;
    try {
      ok = await this.hashService.compare(pass, user.hashedPassword);
    } catch (error) {
      const emailHash = normalizedEmail
        ? crypto
            .createHash('sha256')
            .update(normalizedEmail)
            .digest('hex')
            .substring(0, 8)
        : 'unknown';

      this.logger.error(
        `Erreur lors de la vérification du mot de passe pour ${emailHash}...: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    if (!ok) {
      this.logger.warn(
        `Mot de passe invalide pour: ${normalizedEmail || email}`,
      );
      // ✅ SÉCURITÉ: Même message générique que ci-dessus
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }
    return user;
  }
  private async issueTokens(
    user: User,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    // ✅ CRITIQUE #2: Vérification stricte JWT_REFRESH_SECRET
    const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (!refreshSecret) {
      this.logger.error('❌ JWT_REFRESH_SECRET non défini');
      throw new Error(
        'Configuration de sécurité invalide: JWT_REFRESH_SECRET manquant',
      );
    }

    const refreshExpiresIn = this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
    );

    // ✅ HIGH-04: JTI distincts pour access token et refresh token
    // Empêche toute ambiguïté dans les logs d'audit et les révocations
    const accessJti = uuidv4();
    const refreshJti = uuidv4();
    const accessPayload = {
      sub: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      type: 'user' as const,
      structureId: user.publicId,
      jti: accessJti,
    };
    const refreshPayload = {
      sub: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      type: 'user' as const,
      structureId: user.publicId,
      jti: refreshJti,
    };

    const accessToken = this.jwtService.sign(accessPayload);
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: refreshSecret,
      expiresIn: refreshExpiresIn || '7d',
    } as any);

    // Persist rotation: move old JTI to revoked list, update current JTI
    const oldJti = user.currentRefreshTokenJti;
    user.revokedRefreshTokenJtis = [
      ...(user.revokedRefreshTokenJtis || []),
      oldJti,
    ].filter((jti): jti is string => typeof jti === 'string');
    user.currentRefreshTokenJti = refreshJti;

    // Persist user changes via UserService
    await this.userService.updateRefreshTokens(user.id, {
      currentRefreshTokenJti: user.currentRefreshTokenJti,
      revokedRefreshTokenJtis: user.revokedRefreshTokenJtis,
    });

    return { accessToken, refreshToken };
  }

  async login(dto: LoginDto) {
    const user = await this.validateUser(dto.email, dto.password);

    // ✅ Vérifier d'abord la suppression logique
    if (user.isDeleted) {
      this.logger.warn(
        `Tentative de connexion pour un utilisateur supprimé: ${dto.email}`,
      );
      throw new UnauthorizedException('Compte utilisateur supprimé.');
    }

    // ✅ PHASE 2: Bloquer selon le statut d'approbation
    if (user.approvalStatus === ApprovalStatus.PENDING_APPROVAL) {
      this.logger.warn(
        `Tentative de connexion avec compte en attente d'approbation: ${dto.email}`,
      );
      throw new UnauthorizedException(
        'Votre compte est en attente de validation par notre équipe. Vous recevrez un email une fois votre compte approuvé.',
      );
    }

    if (user.approvalStatus === ApprovalStatus.REJECTED) {
      this.logger.warn(
        `Tentative de connexion avec compte rejeté: ${dto.email}`,
      );
      throw new UnauthorizedException(
        "Votre compte a été rejeté. Veuillez contacter le support pour plus d'informations.",
      );
    }

    // ✅ HIGH-03: Bloquer la connexion si l'email n'est pas vérifié
    // Une application médicale RGPD/HIPAA ne doit pas autoriser des comptes non confirmés
    if (!user.emailVerified) {
      this.logger.warn(
        `Tentative de connexion avec email non vérifié: ${crypto.createHash('sha256').update(dto.email).digest('hex').substring(0, 8)}...`,
      );
      throw new UnauthorizedException(
        'Veuillez vérifier votre adresse email avant de vous connecter. Consultez votre boîte mail.',
      );
    }

    // ✅ Vérification finale d'activité (normalement true après vérification email)
    if (!user.isActive) {
      this.logger.warn(
        `Tentative de connexion pour un utilisateur inactif: ${dto.email}`,
      );
      throw new UnauthorizedException(
        'Compte utilisateur inactif. Veuillez contacter le support.',
      );
    }

    if (user.isTwoFactorEnabled) {
      return { twoFactorRequired: true, userId: user.id };
    }

    return this.issueTokens(user);
  }

  async loginWith2fa(userId: number, twoFactorCode: string) {
    this.logger.log(
      `Tentative de connexion 2FA pour l'utilisateur ID: ${userId}`,
    );
    const user = await this.userService.findUserById(userId);

    if (!user || !user.isActive || user.isDeleted) {
      this.logger.warn(
        `Utilisateur inactif/supprimé ou introuvable lors de la connexion 2FA: ${userId}`,
      );
      throw new UnauthorizedException(
        'Compte utilisateur invalide ou non trouvé.',
      );
    }

    if (!user.isTwoFactorEnabled || !user.twoFactorSecret) {
      this.logger.warn(
        `2FA non activé ou secret manquant pour l'utilisateur: ${userId}`,
      );
      throw new UnauthorizedException(
        'Authentification à deux facteurs non configurée pour cet utilisateur.',
      );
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

    if (!user) {
      throw new UnauthorizedException('Utilisateur non trouvé');
    }

    if (user.currentRefreshTokenJti !== jti) {
      throw new UnauthorizedException('Refresh token invalide');
    }
    return this.issueTokens(user);
  }

  async refreshTokens(refreshToken: string) {
    try {
      const refreshSecret =
        this.configService.get<string>('JWT_REFRESH_SECRET');
      if (!refreshSecret) {
        throw new Error('JWT_REFRESH_SECRET non défini');
      }

      const payload = this.jwtService.verify(refreshToken, {
        secret: refreshSecret,
      }) as { sub: number; jti: string };
      return this.refresh(payload);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Refresh token invalide');
    }
  }

  async revoke(userId: number, jti: string) {
    const user = await this.userService.findUserById(userId);

    if (!user) {
      throw new UnauthorizedException('Utilisateur non trouvé');
    }

    user.revokedRefreshTokenJtis = [
      ...(user.revokedRefreshTokenJtis || []),
      jti,
    ];
    await this.userService.updateRefreshTokens(user.id, {
      revokedRefreshTokenJtis: user.revokedRefreshTokenJtis,
    });
    return { revoked: true };
  }

  /**
   * Demande de réinitialisation de mot de passe
   */
  async forgotPassword(email: string): Promise<void> {
    const token = await this.userService.generatePasswordResetToken(email);

    if (token) {
      // Envoyer l'email avec le token (en arrière-plan)
      this.emailService
        .sendPasswordResetEmail(email, token)
        .then(() =>
          this.logger.log(`Email de réinitialisation envoyé à ${email}`),
        )
        .catch((error) =>
          this.logger.error(`Erreur envoi email (arrière-plan): ${error}`),
        );
    } else {
      // Ne pas révéler si l'email existe ou non
      this.logger.warn(
        `Tentative de réinitialisation pour email inexistant: ${email}`,
      );
    }
  }

  /**
   * Réinitialisation du mot de passe avec token
   */
  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    try {
      const success = await this.userService.resetPassword(token, newPassword);
      if (success) {
        this.logger.log(`Mot de passe réinitialisé avec succès`);
      }
      return success;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Erreur inconnue';
      this.logger.error(`Erreur lors de la réinitialisation: ${errorMessage}`);
      throw error;
    }
  }

  /**
   * Changer le mot de passe (pour utilisateur connecté)
   */
  async changePassword(
    userId: number,
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.userService.changePassword(userId, oldPassword, newPassword);
    this.logger.log(`Mot de passe changé avec succès pour user ${userId}`);

    // ✅ Notification : Mot de passe changé
    if (this.notificationService) {
      try {
        const user = await this.userService.findUserById(userId);
        if (user) {
          await this.notificationService.createNotification({
            userId: user.id,
            type: NotificationType.PASSWORD_CHANGED,
            priority: NotificationPriority.HIGH,
            title: 'Mot de passe modifié',
            message: 'Votre mot de passe a été modifié avec succès.',
            data: { email: user.email },
          });
        }
      } catch (notifError) {
        const errorMessage =
          notifError instanceof Error ? notifError.message : String(notifError);
        this.logger.error(
          `Erreur création notification change password: ${errorMessage}`,
        );
      }
    }

    // ✅ Audit log : Changement de mot de passe
    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          userId,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.USER,
          resourceId: userId,
          endpoint: '/auth/change-password',
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'password_change' },
        });
      } catch (auditError) {
        const errorMessage =
          auditError instanceof Error ? auditError.message : String(auditError);
        this.logger.error(`Erreur audit log change password: ${errorMessage}`);
      }
    }
  }
}
