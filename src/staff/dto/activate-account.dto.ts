import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MinLength,
  Matches,
  IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 📲 Demande d'un nouveau code d'activation (SMS) pour un compte
 * `PENDING_ACTIVATION` créé sans mot de passe.
 */
export class RequestActivationOtpDto {
  @ApiProperty({
    description: 'Email ou téléphone E.164 du compte',
    example: '+243976543210',
  })
  @IsNotEmpty({ message: 'Identifiant (email ou téléphone) requis' })
  @IsString()
  identifier!: string;

  @ApiPropertyOptional({
    description: 'Structure concernée (optionnel)',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID doit être UUID v4' })
  structureId?: string;
}

/**
 * ✅ Activation d'un compte : validation du code + définition du mot de passe.
 */
export class ActivateAccountDto {
  @ApiProperty({
    description: 'Email ou téléphone E.164 du compte',
    example: '+243976543210',
  })
  @IsNotEmpty({ message: 'Identifiant (email ou téléphone) requis' })
  @IsString()
  identifier!: string;

  @ApiProperty({ description: 'Code reçu (SMS ou communiqué)', example: '123456' })
  @IsNotEmpty({ message: 'Code requis' })
  @IsString()
  @Length(4, 8, { message: 'Code invalide' })
  code!: string;

  @ApiProperty({
    description: 'Nouveau mot de passe (min 8 caractères)',
    example: 'MonMotDePasse123',
  })
  @IsNotEmpty({ message: 'Mot de passe requis' })
  @IsString()
  @MinLength(8, { message: 'Mot de passe: minimum 8 caractères' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Le mot de passe doit contenir au moins une lettre et un chiffre',
  })
  password!: string;
}
