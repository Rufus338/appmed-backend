// src/email/email.controller.ts
import {
  Controller,
  Post,
  Body,
  BadRequestException,
  ForbiddenException,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EmailService } from './email.service';
import { SendVerificationDto } from './dto/send-verification.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Email')
@Controller('email')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  // ✅ Rate limiting : 3 tentatives par heure
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('send-verification')
  @ApiOperation({
    summary: 'Envoyer un email de vérification',
    description:
      'Envoie un email de vérification. Maximum 3 tentatives par heure.',
  })
  @ApiBody({ type: SendVerificationDto })
  @ApiResponse({
    status: 200,
    description: 'Email de vérification envoyé avec succès',
  })
  @ApiResponse({
    status: 429,
    description: 'Trop de tentatives (3 max par heure)',
  })
  async send(@Body() dto: SendVerificationDto): Promise<{ message: string }> {
    await this.emailService.sendVerificationEmail(dto.email);
    return { message: 'Email de vérification envoyé avec succès' };
  }

  // ✅ Réenvoi email de vérification
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('resend-verification')
  @ApiOperation({
    summary: "Réenvoyer l'email de vérification",
    description:
      "Réenvoie l'email de vérification si l'email n'est pas déjà vérifié. Maximum 3 tentatives par heure.",
  })
  @ApiBody({ type: SendVerificationDto })
  @ApiResponse({
    status: 200,
    description: 'Email de vérification renvoyé avec succès',
  })
  @ApiResponse({ status: 400, description: 'Email déjà vérifié' })
  @ApiResponse({ status: 404, description: 'Email non trouvé' })
  @ApiResponse({
    status: 429,
    description: 'Trop de tentatives (3 max par heure)',
  })
  async resendVerification(
    @Body() dto: SendVerificationDto,
  ): Promise<{ message: string }> {
    await this.emailService.resendVerificationEmail(dto.email);
    return { message: 'Email de vérification renvoyé avec succès' };
  }

  @Post('confirm')
  @ApiOperation({ summary: "Confirmer l'email avec un token" })
  @ApiResponse({ status: 200, description: 'Email confirmé avec succès' })
  @ApiResponse({ status: 400, description: 'Token invalide ou expiré' })
  async confirm(@Body('token') token: string): Promise<{ message: string }> {
    if (!token) throw new BadRequestException('Token manquant');
    await this.emailService.confirmEmail(token);
    return { message: 'Email confirmé avec succès' };
  }

  // ✅ Endpoint de test SMTP (pour diagnostic - DÉSACTIVÉ en production)
  @Throttle({ default: { limit: 2, ttl: 3600000 } }) // ✅ SÉCURITÉ: 2 tests / heure max
  @UseGuards(JwtAuthGuard)
  @Post('test-smtp')
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Tester la connexion SMTP (dev uniquement)',
    description:
      'Teste si la connexion SMTP est fonctionnelle. Désactivé en production.',
  })
  @ApiBody({ schema: { properties: { email: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Email de test envoyé avec succès' })
  @ApiResponse({ status: 401, description: 'Authentification requise' })
  @ApiResponse({ status: 403, description: 'Désactivé en production' })
  @ApiResponse({ status: 500, description: 'Erreur de connexion SMTP' })
  async testSmtp(
    @Body() dto: { email: string },
    @Req() req: any,
  ): Promise<{ message: string; success: boolean }> {
    // ✅ SÉCURITÉ: Désactiver en production (vecteur d'abus SMTP/spam)
    // ✅ SÉCURITÉ: Désactivé normalement, mais activé pour votre test actuel
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ENABLE_SMTP_TEST !== 'true'
    ) {
      throw new ForbiddenException(
        'Endpoint test-smtp désactivé en production (Défini ENABLE_SMTP_TEST=true pour diagnostiquer)',
      );
    }

    const requesterEmail =
      typeof req?.user?.email === 'string'
        ? req.user.email.trim().toLowerCase()
        : '';
    const normalizedRole = String(req?.user?.role || '').toLowerCase();
    const isAdmin = normalizedRole.includes('admin');
    const targetEmail =
      typeof dto?.email === 'string' && dto.email.trim().length > 0
        ? dto.email.trim().toLowerCase()
        : requesterEmail;

    if (!targetEmail) {
      throw new BadRequestException('Email requis');
    }

    if (!isAdmin && (!requesterEmail || targetEmail !== requesterEmail)) {
      throw new ForbiddenException(
        'Vous ne pouvez envoyer un test SMTP que vers votre propre adresse.',
      );
    }

    const result = await this.emailService.testSmtpConnection(targetEmail);
    return result;
  }
}
