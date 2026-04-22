import { IsString, IsNotEmpty, IsBoolean, IsOptional, IsPhoneNumber } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VerifyAndConsentDto {
  @ApiProperty({
    description: 'Le jeton de vérification reçu par email',
    example: 'a1b2c3d4e5f6...',
  })
  @IsString()
  @IsNotEmpty()
  verificationToken!: string;

  @ApiProperty({
    description: 'Si l\'utilisateur accepte les conditions d\'utilisation',
    example: true,
  })
  @IsBoolean()
  acceptTerms!: boolean;

  @ApiProperty({
    description: 'Si l\'utilisateur consent au traitement de ses données (RGPD)',
    example: true,
  })
  @IsBoolean()
  @IsOptional()
  consentGDPR?: boolean;

  @ApiPropertyOptional({
    description: 'Alias pour consentGDPR (compatibilité)',
    example: true,
  })
  @IsBoolean()
  @IsOptional()
  acceptGDPR?: boolean;

  @ApiPropertyOptional({
    description: 'Numéro de téléphone (optionnel)',
    example: '+243810000000',
  })
  @IsOptional()
  @IsString()
  phone?: string;
}
