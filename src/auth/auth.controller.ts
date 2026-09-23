import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  HttpCode,
  HttpStatus,
  Request,
  Logger,
  NotFoundException,
  UnauthorizedException,
  Patch,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import * as crypto from 'crypto';
import * as path from 'path';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import { validateFileMagicBytes } from '../common/utils/file-validation.util';
import { AuthService } from './auth.service';
import { AuthSecureService } from './services/auth-secure.service';
import { UserService } from '../user/user.service';
import { UploadService } from '../upload/upload.service';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { UpdateStructureDto } from '../user/dto/update-structure.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Login2faDto } from './2fa/dto/login-2fa.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { StaffGuard } from '../staff/staff.guard';
import { JwtService } from '@nestjs/jwt';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly authSecure: AuthSecureService,
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly uploadService: UploadService,
    private readonly configService: ConfigService,
  ) {}

  // ✅ Health check endpoint (pour vérifier que le controller est chargé)
  @SkipThrottle()
  @Get('health')
  @ApiOperation({
    summary: 'Health check',
    description: "Vérifier que le module d'authentification est actif",
  })
  health() {
    return { status: 'ok', module: 'auth', timestamp: new Date() };
  }

  // ✅ INSCRIPTION - Endpoint public avec limitation anti-abus
  @Throttle({ default: { limit: 10, ttl: 3600000 } }) // ✅ SÉCURITÉ: 10 inscriptions / heure (anti mass-registration)
  @Post('signup')
  @ApiOperation({
    summary: 'Inscription',
    description: 'Créer un nouveau compte utilisateur',
  })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({
    status: 201,
    description: 'Utilisateur créé avec succès',
    schema: {
      example: {
        message: 'Utilisateur créé avec succès',
        data: {
          id: 1,
          email: 'user@example.com',
          username: 'user123',
          role: 'USER',
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Données invalides' })
  @ApiResponse({ status: 409, description: 'Email déjà utilisé' })
  async signup(@Body() dto: CreateUserDto) {
    return this.auth.signup(dto);
  }

  // ✅ CONNEXION STANDARD - Endpoint public avec limitation adaptée au taux de tentatives normal
  @Throttle({ default: { limit: 30, ttl: 900000 } }) // ✅ CRITIQUE #8: 30 tentatives / 15 minutes (anti-bruteforce + usage normal)
  @Post('login')
  @ApiOperation({
    summary: 'Connexion standard',
    description:
      'Connexion utilisateur avec email et mot de passe. Maximum 30 tentatives par 15 minutes.',
  })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 200,
    description: 'Connexion réussie avec tokens',
    schema: {
      example: {
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        refresh_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        token_type: 'Bearer',
        expires_in: 3600,
        user: {
          id: 1,
          email: 'user@example.com',
          role: 'USER',
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  @ApiResponse({
    status: 429,
    description:
      'Trop de tentatives (30 max par 15 minutes). Veuillez réessayer plus tard.',
  })
  async login(@Body() dto: LoginDto, @Req() req: ExpressRequest) {
    // ✅ ÉLEVÉE #6: Masquer email dans les logs pour sécurité
    const ip = req.ip || req.socket?.remoteAddress;
    const emailHash = crypto
      .createHash('sha256')
      .update(dto.email)
      .digest('hex')
      .substring(0, 8);
    const ipHash = ip
      ? crypto.createHash('sha256').update(ip).digest('hex').substring(0, 8)
      : 'unknown';
    this.logger.warn(
      `Login attempt from IP: ${ipHash}... for email: ${emailHash}...`,
    );
    return this.auth.login(dto, {
      ipAddress: ip || undefined,
      deviceFingerprint: req.get('X-Device-Fingerprint') || undefined,
    });
  }

  // ✅ CONNEXION UNIFIÉE - Détection automatique User/Staff
  @Throttle({ default: { limit: 30, ttl: 900000 } }) // ✅ CRITIQUE #8: 30 tentatives / 15 minutes (anti-bruteforce + usage normal)
  @Post('unified-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Connexion unifiée (User ou Staff)',
    description:
      "Détecte automatiquement si l'utilisateur est un User ou un Staff et génère le token approprié. Maximum 30 tentatives par 15 minutes.",
  })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 200,
    description: 'Connexion réussie avec token approprié',
    schema: {
      type: 'object',
      properties: {
        access_token: { type: 'string', description: 'Token JWT' },
        token_type: { type: 'string', example: 'Bearer' },
        expires_in: {
          type: 'number',
          description: 'Durée de validité en secondes',
        },
        user_type: { type: 'string', enum: ['user', 'staff'] },
        user: {
          type: 'object',
          description: 'Informations utilisateur (si user_type = user)',
        },
        staff: {
          type: 'object',
          description: 'Informations staff (si user_type = staff)',
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  @ApiResponse({
    status: 429,
    description:
      'Trop de tentatives (30 max par 15 minutes). Veuillez réessayer plus tard.',
  })
  async unifiedLogin(@Body() dto: LoginDto, @Req() req: ExpressRequest) {
    // ✅ ÉLEVÉE #6: Masquer email dans les logs pour sécurité
    const ip = req.ip || req.socket?.remoteAddress;
    const emailHash = crypto
      .createHash('sha256')
      .update(dto.email)
      .digest('hex')
      .substring(0, 8);
    const ipHash = ip
      ? crypto.createHash('sha256').update(ip).digest('hex').substring(0, 8)
      : 'unknown';
    this.logger.warn(
      `SIH unified login attempt from IP: ${ipHash}... for email: ${emailHash}...`,
    );

    const clientInfo = {
      ipAddress: ip || 'unknown',
      userAgent: req.get('User-Agent') || '',
      deviceFingerprint: req.get('X-Device-Fingerprint') || '',
      sessionId: req.get('X-Session-ID') || '',
      timestamp: new Date(),
    };

    // ✅ DÉTECTION AUTOMATIQUE USER vs STAFF (NOUVEAU SYSTÈME UNIQUEMENT)
    // 1. Essayer d'abord avec le nouveau système (AuthSecureService) pour les staff
    try {
      const result = await this.authSecure.login({
        email: dto.email,
        password: dto.password,
        clientInfo,
      });

      // Si succès, c'est un staff (nouveau système)
      this.logger.log(
        `[UNIFIED-LOGIN] ✅ Connexion réussie via nouveau système (Staff)`,
      );
      return result;
    } catch (error) {
      // Si échec avec AuthSecureService, essayer avec AuthService pour les users
      if (error instanceof UnauthorizedException) {
        this.logger.debug(
          `[UNIFIED-LOGIN] Nouveau système échoué, tentative avec AuthService (User): ${error.message}`,
        );
      } else {
        this.logger.error(
          `[UNIFIED-LOGIN] Nouveau système a levé une erreur inattendue, tentative avec AuthService (User): ${
            error instanceof Error ? error.message : 'Unknown error'
          }`,
          error instanceof Error ? error.stack : undefined,
        );
      }

      // 2. Utiliser AuthService.login() pour les users (pas de staff legacy)
      try {
        const tokens = await this.auth.login(dto, {
          ipAddress: ip || undefined,
          deviceFingerprint: clientInfo.deviceFingerprint || undefined,
        });

        // Si 2FA requis, retourner l'info
        if (tokens && 'twoFactorRequired' in tokens) {
          return tokens;
        }

        // Retourner le format unifié pour les users (avec structure info)
        this.logger.log(
          `[UNIFIED-LOGIN] ✅ Connexion réussie via AuthService (User)`,
        );
        return await this.buildUnifiedUserLoginResponse(dto.email, {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
      } catch (userError) {
        // Si les deux échouent, propager l'erreur
        this.logger.error(
          `[UNIFIED-LOGIN] ❌ Échec connexion: ${
            userError instanceof Error ? userError.message : 'Unknown error'
          }`,
          userError instanceof Error ? userError.stack : undefined,
        );
        throw userError;
      }
    }
  }

  private async buildUnifiedUserLoginResponse(
    email: string,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    const baseResponse = {
      requiresStructureSelection: false,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      token_type: 'Bearer' as const,
      expires_in: 3600,
      user_type: 'user' as const,
    };

    const minimalUser = this.decodeUnifiedUserAccessToken(
      tokens.accessToken,
      email,
    );

    let userInfo = null;
    try {
      userInfo = await this.userService.findByEmail(email);
    } catch (error) {
      this.logger.error(
        `[UNIFIED-LOGIN] Échec récupération profil user après authentification: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        error instanceof Error ? error.stack : undefined,
      );
      return {
        ...baseResponse,
        user: minimalUser,
      };
    }

    if (!userInfo) {
      return {
        ...baseResponse,
        user: minimalUser,
      };
    }

    let subscriptionSummary: Awaited<
      ReturnType<UserService['getSubscriptionSummary']>
    >;

    try {
      subscriptionSummary = await this.userService.getSubscriptionSummary(
        userInfo.id,
      );
    } catch (error) {
      this.logger.error(
        `[UNIFIED-LOGIN] Échec récupération abonnement user=${userInfo.id}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    const structureData = {
      publicId: userInfo.publicId,
      legalName: userInfo.legalName,
      registrationNumber: userInfo.registrationNumber,
      structureType: userInfo.structureType,
      legalForm: userInfo.legalForm,
      address: userInfo.address,
      phone: userInfo.phone,
      country: userInfo.country,
      city: userInfo.city,
      name: userInfo.name,
      email: userInfo.email,
      profilePhoto: userInfo.profilePhoto,
      website: userInfo.website,
      specialties: userInfo.specialties,
      services: userInfo.services,
      capacity: userInfo.capacity,
      directorName: userInfo.directorName,
      directorPhone: userInfo.directorPhone,
      directorEmail: userInfo.directorEmail,
      billingContactName: userInfo.billingContactName,
      billingContactEmail: userInfo.billingContactEmail,
      billingContactPhone: userInfo.billingContactPhone,
    };

    return {
      ...baseResponse,
      user: {
        publicId: userInfo.publicId,
        id: userInfo.id,
        email: userInfo.email,
        role: userInfo.role,
        subscription: subscriptionSummary,
        structure: structureData,
      },
    };
  }

  private decodeUnifiedUserAccessToken(accessToken: string, email: string) {
    const normalizedEmail = email?.toLowerCase().trim();

    try {
      const decoded = this.jwtService.decode(accessToken);
      if (!decoded || typeof decoded !== 'object') {
        return normalizedEmail ? { email: normalizedEmail } : undefined;
      }

      const payload = decoded as Record<string, unknown>;
      const rawId = payload.userId ?? payload.sub;
      const parsedId =
        typeof rawId === 'number'
          ? rawId
          : typeof rawId === 'string' && rawId.trim() !== ''
            ? Number(rawId)
            : undefined;
      const emailFromToken =
        typeof payload.email === 'string' && payload.email.trim() !== ''
          ? payload.email
          : normalizedEmail;
      const role = typeof payload.role === 'string' ? payload.role : undefined;

      if (
        parsedId === undefined &&
        !emailFromToken &&
        role === undefined
      ) {
        return undefined;
      }

      return {
        id: Number.isFinite(parsedId) ? parsedId : undefined,
        email: emailFromToken,
        role,
      };
    } catch (error) {
      this.logger.warn(
        `[UNIFIED-LOGIN] Impossible de décoder le token utilisateur pour enrichissement minimal: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
      return normalizedEmail ? { email: normalizedEmail } : undefined;
    }
  }

  // ✅ REFRESH TOKEN - Rafraîchir les tokens (Staff nouveau système + Users)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rafraîchir les tokens',
    description:
      'Obtenir de nouveaux tokens avec un refresh token valide. Supporte les staff (nouveau système) et les users.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        refresh_token: {
          type: 'string',
          description:
            'Refresh token précédemment émis (staff: membershipId, user: sub)',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        },
      },
      required: ['refresh_token'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Tokens rafraîchis avec succès',
    schema: {
      type: 'object',
      properties: {
        access_token: { type: 'string', description: 'Nouveau token JWT' },
        refresh_token: { type: 'string', description: 'Nouveau refresh token' },
        token_type: { type: 'string', example: 'Bearer' },
        expires_in: {
          type: 'number',
          description: 'Durée de validité en secondes',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Refresh token invalide, expiré ou révoqué',
  })
  async refresh(
    @Body() body: any,
    @Req() req: ExpressRequest,
  ) {
    const clientInfo = {
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || '',
      deviceFingerprint: req.get('X-Device-Fingerprint') || '',
      sessionId: req.get('X-Session-ID') || '',
      timestamp: new Date(),
    };

    // ✅ COMPATIBILITÉ (sans affaiblir la sécurité) : accepter le refresh token
    // sous plusieurs formes selon le client — corps snake_case, camelCase,
    // en-tête dédié ou cookie. La vérification cryptographique reste identique.
    const refreshToken: string | undefined =
      (typeof body?.refresh_token === 'string' && body.refresh_token) ||
      (typeof body?.refreshToken === 'string' && body.refreshToken) ||
      req.get('X-Refresh-Token') ||
      (req as any)?.cookies?.refresh_token ||
      undefined;

    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token manquant');
    }

    try {
      // Détecter le type de token (staff nouveau système vs user)
      // ✅ SÉCURITÉ: Vérifier avec JWT_REFRESH_SECRET, pas le secret des access tokens
      const refreshSecret =
        this.configService.get<string>('JWT_REFRESH_SECRET');
      if (!refreshSecret) {
        throw new UnauthorizedException('Configuration serveur invalide');
      }
      const payload = this.jwtService.verify(refreshToken, {
        secret: refreshSecret,
      }) as any;

      // Si le token contient membershipId, c'est un staff (nouveau système)
      if (payload.membershipId) {
        this.logger.log(
          `[REFRESH] Staff (nouveau système) - membershipId: ${payload.membershipId}`,
        );
        const result = await this.authSecure.refreshTokens(
          refreshToken,
          clientInfo,
        );
        return {
          access_token: result.accessToken,
          refresh_token: result.refreshToken,
          token_type: 'Bearer',
          expires_in: result.expiresIn,
        };
      }

      // Sinon, c'est un user (pas de membershipId, pas de type 'staff')
      if (payload.sub && !payload.membershipId && payload.type !== 'staff') {
        this.logger.log(`[REFRESH] User - userId: ${payload.sub}`);
        const tokens = await this.auth.refreshTokens(refreshToken);
        return {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
          token_type: 'Bearer',
          expires_in: 3600,
        };
      }

      // Token invalide (pas de membershipId ni de sub valide)
      throw new UnauthorizedException('Token invalide: format non reconnu');
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      // Si la vérification échoue, essayer avec AuthService (user)
      this.logger.debug(
        `[REFRESH] Vérification échouée, tentative avec AuthService (User)`,
      );
      try {
        const tokens = await this.auth.refreshTokens(refreshToken);
        return {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
          token_type: 'Bearer',
          expires_in: 3600,
        };
      } catch (userError) {
        this.logger.error(
          `[REFRESH] ❌ Échec refresh: ${userError instanceof Error ? userError.message : 'Unknown error'}`,
        );
        throw new UnauthorizedException('Refresh token invalide');
      }
    }
  }

  // ✅ DÉCONNEXION UNIFIÉE - Staff (nouveau système) + Users
  @Post('unified-logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Déconnexion unifiée',
    description:
      'Révoque le token courant et met fin à la session. Supporte les staff (nouveau système) et les users.',
  })
  @ApiResponse({
    status: 200,
    description: 'Déconnexion réussie',
    schema: { example: { message: 'Déconnexion réussie' } },
  })
  @ApiResponse({ status: 401, description: 'Token invalide' })
  async unifiedLogout(@Req() req: any) {
    // Le guard JWT attache le payload décodé dans req.user
    const { sub, membershipId, identityId, jti, type } = req.user || {};

    // Extraire le token depuis les headers
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.replace('Bearer ', '') || '';

    // Si le token contient membershipId, c'est un staff (nouveau système)
    if (membershipId) {
      const identityIdToUse = sub || identityId;
      if (!identityIdToUse) {
        this.logger.error(
          `[UNIFIED-LOGOUT] Staff: Aucun identityId/sub présent dans le token`,
        );
        throw new BadRequestException('Token invalide: identityId manquant');
      }

      this.logger.log(
        `[UNIFIED-LOGOUT] Déconnexion Staff (nouveau système) - identityId: ${identityIdToUse}, membershipId: ${membershipId}`,
      );
      await this.authSecure.logout(identityIdToUse, accessToken);
      return { message: 'Déconnexion réussie' };
    }

    // Sinon, c'est un user (pas de membershipId)
    if (sub && typeof sub === 'number' && !membershipId && type !== 'staff') {
      if (!jti) {
        this.logger.warn(
          `[UNIFIED-LOGOUT] User: Aucun jti présent dans le token pour userId: ${sub}`,
        );
        return { message: 'Déconnexion réussie (token sans jti)' };
      }

      this.logger.log(
        `[UNIFIED-LOGOUT] Déconnexion User - userId: ${sub}, jti: ${jti}`,
      );
      await this.auth.revoke(sub, jti);
      return { message: 'Déconnexion réussie' };
    }

    // Token invalide (pas de membershipId ni de sub valide)
    this.logger.error(`[UNIFIED-LOGOUT] Token invalide: format non reconnu`);
    throw new BadRequestException('Token invalide: format non reconnu');
  }

  // ✅ CONNEXION 2FA - Authentification à deux facteurs
  @Throttle({ default: { limit: 10, ttl: 600000 } }) // ✅ SÉCURITÉ: 10 tentatives / 10 min (anti-brute-force TOTP)
  @Post('2fa/login')
  @ApiOperation({
    summary: 'Connexion avec 2FA',
    description: 'Connexion avec authentification à deux facteurs',
  })
  @ApiBody({ type: Login2faDto })
  @ApiResponse({
    status: 200,
    description: 'Connexion 2FA réussie',
    schema: {
      example: {
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        user: {
          id: 1,
          email: 'user@example.com',
          twoFactorEnabled: true,
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Code 2FA invalide' })
  async login2fa(@Body() dto: Login2faDto, @Req() req: ExpressRequest) {
    return this.auth.loginWith2fa(dto.userId, dto.code, {
      ipAddress: req.ip,
      deviceFingerprint: req.get('X-Device-Fingerprint') || undefined,
    });
  }

  // ✅ MOT DE PASSE OUBLIÉ - Demande de réinitialisation
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // ✅ ÉLEVÉ #5: 5 tentatives par 15 minutes (assouplissement pour dev)
  @Post('forgot-password')
  @ApiOperation({
    summary: 'Demander la réinitialisation du mot de passe',
    description: 'Envoie un email avec un lien de réinitialisation',
  })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Email de réinitialisation envoyé',
    schema: {
      example: {
        message:
          'Si votre email existe, vous recevrez un lien de réinitialisation',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Email invalide' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    if (!dto.email) {
      throw new BadRequestException('Email requis');
    }
    return this.auth.forgotPassword(dto.email);
  }

  // ✅ RÉINITIALISATION MOT DE PASSE - Avec token
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // ✅ ÉLEVÉ #5: 5 tentatives par 15 minutes
  @Post('reset-password')
  @ApiOperation({
    summary: 'Réinitialiser le mot de passe',
    description: 'Réinitialise le mot de passe avec le token reçu par email',
  })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Mot de passe réinitialisé avec succès',
    schema: {
      example: {
        message: 'Mot de passe réinitialisé avec succès',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Token invalide ou expiré' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    try {
      return await this.auth.resetPassword(dto.token, dto.newPassword);
    } catch (userResetError) {
      // Fallback pour les comptes Identity/AuthAccount (staff membership)
      try {
        return await this.authSecure.resetPassword(dto.token, dto.newPassword);
      } catch (identityResetError) {
        throw identityResetError;
      }
    }
  }

  // ✅ CHANGEMENT DE MOT DE PASSE - Pour utilisateur connecté
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @Throttle({ default: { limit: 5, ttl: 3600000 } }) // 5 tentatives par heure
  @Post('change-password')
  @ApiOperation({
    summary: 'Changer le mot de passe',
    description:
      "Change le mot de passe de l'utilisateur connecté. Nécessite l'ancien mot de passe.",
  })
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Mot de passe changé avec succès',
    schema: {
      example: {
        message: 'Mot de passe changé avec succès',
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Ancien mot de passe incorrect' })
  @ApiResponse({ status: 400, description: 'Données invalides' })
  async changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    const userId = req.user?.sub || req.user?.userId;
    if (!userId) {
      throw new BadRequestException('Utilisateur non authentifié');
    }

    await this.auth.changePassword(userId, dto.oldPassword, dto.newPassword);
    return { message: 'Mot de passe changé avec succès' };
  }

  // ✅ DÉCONNEXION - Avec authentification
  @Post('logout')
  @UseGuards(JwtAuthGuard, StaffGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Déconnexion',
    description: "Déconnecte l'utilisateur et révoque le token",
  })
  @ApiResponse({
    status: 200,
    description: 'Déconnexion réussie',
    schema: {
      example: {
        message: 'Déconnexion réussie',
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Token invalide' })
  async logout(@Req() req: any) {
    // Supporter plusieurs formes de payload retournées par les différentes stratégies/guards:
    // - { sub, jti }
    // - { userId, jti }
    // - { id, jti }
    const userId = req.user?.userId ?? req.user?.sub ?? req.user?.id;
    const jti = req.user?.jti;

    if (!userId) {
      // Fournir un message clair plutôt qu'une erreur silencieuse
      throw new BadRequestException('Utilisateur introuvable dans le token');
    }

    return this.auth.revoke(userId, jti);
  }

  // ✅ PROFIL UTILISATEUR - Avec authentification
  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Obtenir le profil utilisateur',
    description:
      "Récupère les informations du profil de l'utilisateur connecté",
  })
  @ApiResponse({
    status: 200,
    description: 'Profil utilisateur',
    schema: {
      example: {
        id: 1,
        email: 'user@example.com',
        username: 'user123',
        role: 'USER',
        twoFactorEnabled: false,
        createdAt: '2024-01-15T10:00:00Z',
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Token invalide' })
  getProfile(@Req() req: any) {
    return req.user;
  }

  // ✅ UPGRADE TOKEN - Conversion User vers Staff (TODO: Implémenter)
  @Post('upgrade-token')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Upgrader un token User vers Staff',
    description:
      'Convertit un token utilisateur en token staff si un compte staff existe',
  })
  @ApiResponse({
    status: 200,
    description: 'Token upgradé avec succès',
  })
  @ApiResponse({ status: 404, description: 'Aucun compte staff trouvé' })
  async upgradeToken(@Request() req: any) {
    // TODO: Implémenter cette méthode dans EnhancedAuthService
    return { message: 'Fonctionnalité en cours de développement' };
  }

  // ✅ DÉTECTION TYPE TOKEN - Utilitaire (TODO: Implémenter)
  @Get('token-type')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Détecter le type de token',
    description: 'Identifie si le token est de type user ou staff',
  })
  @ApiResponse({
    status: 200,
    description: 'Type de token détecté',
  })
  async getTokenType(@Request() req: any) {
    // TODO: Implémenter cette méthode dans EnhancedAuthService
    return { message: 'Fonctionnalité en cours de développement' };
  }

  // ✅ CRITIQUE #1: Endpoint de diagnostic - PROTÉGÉ EN PRODUCTION
  @Post('test-find-email')
  @UseGuards(JwtAuthGuard, StaffGuard) // ✅ Protection stricte JWT + StaffGuard
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Test de recherche par email (DIAGNOSTIC - Admin uniquement)',
    description:
      'Endpoint de diagnostic réservé aux administrateurs. BLOQUÉ EN PRODUCTION.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', example: 'admin.local@hopital-central.com' },
      },
      required: ['email'],
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Endpoint non disponible en production',
  })
  @ApiResponse({ status: 401, description: 'Accès non autorisé' })
  async testFindEmail(@Body() body: { email: string }, @Req() req: any) {
    // ✅ CRITIQUE #1: BLOQUER EN PRODUCTION
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException('Endpoint non disponible en production');
    }

    // ✅ Vérifier que l'utilisateur est admin (isolation tenant stricte)
    const userRole = req.user?.role;
    if (userRole !== 'ADMIN' && userRole !== 'ADMIN_LOCAL') {
      throw new UnauthorizedException('Accès réservé aux administrateurs');
    }

    // ✅ Isolation tenant stricte
    const tenantId = req.user?.userId ?? req.user?.sub;
    if (!tenantId) {
      throw new UnauthorizedException('Tenant ID manquant');
    }

    const email = body.email?.toLowerCase().trim();
    const emailHash = crypto
      .createHash('sha256')
      .update(email)
      .digest('hex')
      .substring(0, 8);
    this.logger.log(
      `[TEST] Recherche pour email: ${emailHash}... (tenant: ${tenantId})`,
    );

    try {
      // Test user avec isolation tenant (staff legacy supprimé)
      const user = await this.userService.findByEmail(email);
      const userResult =
        user && user.id === tenantId
          ? {
              found: true,
              id: user.id,
              email: user.email,
              isActive: user.isActive,
              isDeleted: user.isDeleted,
            }
          : { found: false };

      return {
        email: emailHash + '...', // ✅ Masquer email dans la réponse
        user: userResult,
        message:
          'Test de recherche terminé (données masquées pour sécurité) - Staff legacy supprimé',
      };
    } catch (error) {
      this.logger.error(
        `[TEST] Erreur lors du test: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      throw new BadRequestException('Erreur lors du test');
    }
  }

  // ========================================
  // FORGOT PASSWORD UNIFIÉ (USER + STAFF)
  // ========================================

  /**
   * Mot de passe oublié unifié - Détecte automatiquement USER ou STAFF
   */
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // ✅ ÉLEVÉ #5: 5 tentatives par 15 minutes (assouplissement pour dev)
  @Post('forgot-password-unified')
  @ApiOperation({
    summary: 'Mot de passe oublié (Unifié USER/STAFF)',
    description:
      "Détecte automatiquement si l'email appartient à un USER ou un STAFF et envoie l'email de réinitialisation approprié. Maximum 5 tentatives par 15 minutes.",
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: {
          type: 'string',
          example: 'user@example.com ou staff@example.com',
          description: 'Email du compte (USER ou STAFF)',
        },
      },
      required: ['email'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Email envoyé si le compte existe',
    schema: {
      example: {
        message:
          'Si votre email existe, vous recevrez un lien de réinitialisation dans quelques instants.',
      },
    },
  })
  @ApiResponse({
    status: 429,
    description: 'Trop de tentatives (5 max par 15 minutes)',
  })
  async forgotPasswordUnified(@Body('email') email: string) {
    if (!email) {
      throw new BadRequestException('Email requis');
    }

    // ✅ SÉCURITÉ: Tenter d'abord la nouvelle architecture (Identity/Staff unifié)
    const secureResult = await this.authSecure.initiatePasswordReset(email);

    // ✅ Si NON trouvé dans le nouveau système, tenter le système legacy (Propriétaires/Hospitals)
    if (!secureResult.found) {
      await this.auth.forgotPassword(email);
    }

    // Message générique pour ne pas révéler le type de compte
    return {
      message:
        'Si votre email existe, vous recevrez un lien de réinitialisation dans quelques instants.',
    };
  }

  // ========================================
  // WORKFLOW SIH - SÉLECTION STRUCTURE
  // ========================================

  /**
   * 🏥 SÉLECTION STRUCTURE - Étape 2 du workflow SIH
   */
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // ✅ SÉCURITÉ: 10 sélections / 15 min (anti brute-force membershipId)
  @Post('select-structure')
  @ApiOperation({
    summary: 'Sélectionner une structure (Étape 2 workflow SIH)',
    description:
      'Permet de sélectionner une structure après login et génère un JWT contextualisé.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        tempToken: {
          type: 'string',
          description: 'Token temporaire reçu lors du login',
        },
        membershipId: {
          type: 'string',
          description: 'ID du membership à activer',
        },
      },
      required: ['tempToken', 'membershipId'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Structure sélectionnée avec succès',
    schema: {
      example: {
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        expiresIn: 3600,
        identity: { id: 'uuid', fullName: 'Dr. Martin' },
        membership: { id: 'uuid', structureId: 'uuid', roles: ['MEDECIN'] },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token temporaire invalide ou membership non autorisé',
  })
  async selectStructure(
    @Body() body: { tempToken: string; membershipId: string },
    @Req() req: any,
  ) {
    const clientInfo = {
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.get('User-Agent') || '',
      deviceFingerprint: req.get('X-Device-Fingerprint') || '',
      sessionId: req.get('X-Session-ID') || '',
      timestamp: new Date(),
    };

    // ✅ IMPLÉMENTATION COMPLÈTE via AuthSecureService
    return await this.authSecure.selectStructure({
      tempToken: body.tempToken,
      membershipId: body.membershipId,
      clientInfo,
    });
  }

  // ✅ Note: le health check principal est dans main.ts (/api/health)
  // Ce healthz est spécifiquement pour Kubernetes readiness/liveness probes

  /**
   * 🏥 HEALTH CHECK ALTERNATIF - /healthz
   * Format standard Kubernetes
   */
  @Get('healthz')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Health Check Kubernetes (/healthz)',
    description:
      'Endpoint health check standard pour Kubernetes et orchestrateurs',
  })
  @ApiResponse({
    status: 200,
    description: 'Service sain',
    schema: {
      example: 'ok',
    },
  })
  getHealthz() {
    return 'ok';
  }

  // ========================================
  // PROFIL UTILISATEUR (USER ACCOUNT)
  // ========================================

  /**
   * 🏥 GET /auth/me/profile - Profil complet de l'utilisateur connecté (user type)
   * Retourne les infos de la structure + utilisateur
   */
  @Get('me/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Profil utilisateur avec infos structure',
    description:
      "Retourne le profil complet de l'utilisateur (propriétaire de structure) avec les informations de l'hôpital",
  })
  @ApiResponse({ status: 200, description: 'Profil utilisateur + structure' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  async getMyUserProfile(@Req() req: any) {
    const userId = req.user?.sub || req.user?.userId || req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Utilisateur non identifié');
    }
    return this.userService.getById(userId);
  }

  /**
   * 🏥 PATCH /auth/me/structure - Mise à jour de la structure (user type)
   * Permet à un utilisateur de mettre à jour les informations de son hôpital
   */
  @Patch('me/structure')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Mettre à jour les infos de la structure',
    description:
      "Permet au propriétaire d'une structure (utilisateur) de mettre à jour les informations de son hôpital/clinique",
  })
  @ApiResponse({
    status: 200,
    description: 'Structure mise à jour avec succès',
  })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiBody({ type: UpdateStructureDto })
  async updateMyStructure(@Req() req: any, @Body() dto: UpdateStructureDto) {
    const userId = req.user?.sub || req.user?.userId || req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Utilisateur non identifié');
    }
    return this.userService.updateStructureInfo(userId, dto, undefined, req);
  }

  /**
   * 🏥 POST /auth/me/structure/photo - Upload photo de profil de la structure (user type)
   */
  @Post('me/structure/photo')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
      fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
        ];
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

        if (!allowedMimeTypes.includes(file.mimetype)) {
          return cb(
            new BadRequestException(
              'Seuls les fichiers JPEG, PNG et WebP sont autorisés',
            ),
            false,
          );
        }

        const ext = path.extname(file.originalname).toLowerCase();
        if (!allowedExtensions.includes(ext)) {
          return cb(
            new BadRequestException('Extension de fichier non autorisée'),
            false,
          );
        }

        cb(null, true);
      },
    }),
  )
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Uploader la photo de profil de sa structure',
    description:
      'Permet au propriétaire user de glisser-déposer/uploader le logo de sa structure.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Fichier image (JPEG, PNG, WebP - max 5 MB)',
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Photo uploadée avec succès' })
  @ApiResponse({ status: 400, description: 'Fichier invalide' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  async uploadMyStructurePhoto(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const userId = req.user?.sub || req.user?.userId || req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Utilisateur non identifié');
    }

    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    if (!file.buffer) {
      throw new BadRequestException('Fichier invalide');
    }

    // ✅ SÉCURITÉ: Validation réelle des magic bytes avant écriture disque
    validateFileMagicBytes(file.buffer, file.mimetype);

    // ✅ Upload sur Cloudflare R2 (pas de stockage local)
    const photoUrl = await this.uploadService.uploadProfilePhoto(file);
    return this.userService.updateProfilePhoto(userId, photoUrl);
  }
}
