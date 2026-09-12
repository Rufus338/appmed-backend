import { IsNotEmpty, IsString, MaxLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Login unifié.
 *
 * `email` accepte désormais **email OU téléphone E.164** pour permettre aux
 * comptes créés avec un numéro (sans email) de s'authentifier. Le nom du champ
 * est conservé pour compatibilité avec les clients existants ; il est traité
 * comme un identifiant par `AuthSecureService.login()`.
 */
export class LoginDto {
  @ApiProperty({
    description: 'Email ou numéro de téléphone E.164',
    example: 'test@hopital.com',
    oneOf: [
      { type: 'string', format: 'email' },
      { type: 'string', example: '+243976543210' },
    ],
  })
  @IsNotEmpty({ message: 'Identifiant (email ou téléphone) requis' })
  @IsString()
  @MaxLength(255) // ✅ ÉLEVÉE #5: Limiter longueur identifiant
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$|^\+?[1-9]\d{6,14}$/, {
    message: 'Identifiant invalide (email ou téléphone E.164 attendu)',
  })
  email!: string;

  @ApiProperty({ example: 'Motdepasse123' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(128) // ✅ ÉLEVÉE #5: Limiter longueur password (protection DoS)
  password!: string;
}
