import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Get,
  ValidationPipe,
  UsePipes,
  Logger,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from '@nestjs/swagger';

// Services
import { AuthService } from './auth.service.unified';
import { AuditService } from '../audit/audit.service';

// DTOs
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

// Guards et decorators
import { JwtAuthGuard } from './guards/jwt-auth.guard.unified';
import { Public } from '../common/decorators/public.decorator';

// Types pour audit
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

/**
 * Contrôleur d'authentification unifié
 * 
 * Gère l'authentification pour users et staff avec audit complet
 */
@ApiTags('Authentication')
@Controller('auth')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Connexion unifiée (user ou staff)
   * ✅ CRITIQUE #4: Rate limiting strict
   */
  @Public()
  @Throttle({ default: { limit: 3, ttl: 900000 } }) // 3 tentatives / 15 minutes
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Connexion unifiée', 
    description: 'Authentification pour users standards et staff médical. Maximum 3 tentatives par 15 minutes.' 
  })
  @ApiResponse({ status: 200, description: 'Connexion réussie', type: AuthResponseDto })
  @ApiResponse({ status: 401, description: 'Identifiants invalides' })
  @ApiResponse({ status: 429, description: 'Trop de tentatives. Veuillez réessayer dans 15 minutes.' })
  @ApiBody({ type: LoginDto })
  async login(@Body() loginDto: LoginDto, @Req() request: any): Promise<AuthResponseDto> {
    // ✅ CRITIQUE #4: Log des tentatives de connexion
    const ip = request.ip || request.socket.remoteAddress;
    this.logger.warn(`Unified login attempt from IP: ${ip} for email: ${loginDto.email}`);
    try {
      const result = await this.authService.login(loginDto);
      
      // Audit de la connexion réussie
      await this.auditService.logAuthentication(
        AuditAction.LOGIN,
        result.user.id,
        result.user.staffId,
        request.ip,
        request.get('User-Agent'),
        true,
      );

      return result;
    } catch (error) {
      // Audit de la tentative de connexion échouée
      await this.auditService.logAuthentication(
        AuditAction.LOGIN,
        0, // ID inconnu
        undefined,
        request.ip,
        request.get('User-Agent'),
        false,
        error.message,
      );
      
      throw error;
    }
  }

  /**
   * Inscription utilisateur
   */
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ 
    summary: 'Inscription utilisateur', 
    description: 'Créer un nouveau compte utilisateur standard' 
  })
  @ApiResponse({ status: 201, description: 'Compte créé avec succès', type: AuthResponseDto })
  @ApiResponse({ status: 400, description: 'Données invalides ou utilisateur existant' })
  @ApiBody({ type: RegisterDto })
  async register(@Body() registerDto: RegisterDto, @Req() request: any): Promise<AuthResponseDto> {
    const result = await this.authService.register(registerDto);
    
    // Audit de l'inscription
    await this.auditService.logAsync({
      userId: result.user.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.USER,
      resourceId: result.user.id,
      endpoint: '/auth/register',
      httpMethod: 'POST',
      ipAddress: request.ip,
      userAgent: request.get('User-Agent'),
      success: true,
      metadata: {
        email: registerDto.email,
        registrationType: 'standard',
      },
    });

    return result;
  }

  /**
   * Rafraîchissement des tokens
   */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ 
    summary: 'Rafraîchir les tokens', 
    description: 'Obtenir de nouveaux tokens avec un refresh token valide' 
  })
  @ApiResponse({ status: 200, description: 'Tokens rafraîchis' })
  @ApiResponse({ status: 401, description: 'Refresh token invalide' })
  @ApiBody({ type: RefreshTokenDto })
  async refresh(@Body() refreshTokenDto: RefreshTokenDto): Promise<any> {
    return this.authService.refreshTokens(refreshTokenDto.refreshToken);
  }

  /**
   * Déconnexion
   */
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Déconnexion' })
  @ApiResponse({ status: 200, description: 'Déconnexion réussie' })
  @ApiBearerAuth()
  async logout(@Req() request: any): Promise<{ message: string }> {
    const user = request.user;
    const token = request.get('Authorization')?.replace('Bearer ', '');
    
    await this.authService.logout(user.id, token);
    
    // Audit de la déconnexion
    await this.auditService.logAuthentication(
      AuditAction.LOGOUT,
      user.id,
      user.staffId,
      request.ip,
      request.get('User-Agent'),
      true,
    );

    return { message: 'Déconnexion réussie' };
  }

  /**
   * Profil utilisateur actuel
   */
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  @ApiOperation({ summary: 'Obtenir le profil utilisateur actuel' })
  @ApiResponse({ status: 200, description: 'Profil utilisateur' })
  @ApiBearerAuth()
  async getProfile(@Req() request: any): Promise<any> {
    const user = request.user;
    
    // Retourner les informations de profil sans données sensibles
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      type: user.tokenType,
      staffId: user.staffId,
      staffRole: user.staffRole,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
    };
  }

  /**
   * Vérification de la validité du token
   */
  @UseGuards(JwtAuthGuard)
  @Get('verify')
  @ApiOperation({ summary: 'Vérifier la validité du token' })
  @ApiResponse({ status: 200, description: 'Token valide' })
  @ApiResponse({ status: 401, description: 'Token invalide' })
  @ApiBearerAuth()
  async verifyToken(): Promise<{ valid: boolean; message: string }> {
    return {
      valid: true,
      message: 'Token valide',
    };
  }
}
