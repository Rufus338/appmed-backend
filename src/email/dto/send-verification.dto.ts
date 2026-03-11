// src/email/dto/send-verification.dto.ts
import { IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SendVerificationDto {
  @ApiProperty({
    description: 'Adresse e-mail pour envoi du token de vérification',
  })
  @IsEmail()
  readonly email!: string;
}
