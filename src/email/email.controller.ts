// src/email/email.controller.ts
import {
  Controller,
  Post,
  Body,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { EmailService } from './email.service';
import { SendVerificationDto } from './dto/send-verification.dto';

@ApiTags('Email')
@Controller('email')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  @Post('send-verification')
  @ApiOperation({ summary: 'Envoyer un email de vérification' })
  @ApiResponse({ status: 204, description: 'Envoyé avec succès' })
  async send(
    @Body() dto: SendVerificationDto,
  ): Promise<void> {
    await this.emailService.sendVerificationEmail(dto.email);
  }

  @Post('confirm')
  @ApiOperation({ summary: 'Confirmer l’email avec un token' })
  @ApiResponse({ status: 204, description: 'Confirmé avec succès' })
  async confirm(@Body('token') token: string): Promise<void> {
    if (!token) throw new BadRequestException('Token manquant');
    await this.emailService.confirmEmail(token);
  }
}
