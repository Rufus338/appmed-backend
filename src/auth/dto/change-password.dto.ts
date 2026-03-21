import {
  IsString,
  MinLength,
  IsNotEmpty,
  MaxLength,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(128) // ✅ MOYENNE #11: Limiter longueur password (protection DoS)
  oldPassword!: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MinLength(12, {
    message: 'Le mot de passe doit contenir au moins 12 caractères',
  })
  @MaxLength(128, {
    message: 'Le mot de passe ne peut pas dépasser 128 caractères',
  }) // ✅ SÉCURITÉ: Politique de mot de passe uniforme (min 12 caractères)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#.,\-_+])[A-Za-z\d@$!%*?&#.,\-_+]+$/, {
    message:
      'Le mot de passe doit contenir au moins 12 caractères, incluant une majuscule, une minuscule, un chiffre et un caractère spécial (@$!%*?&#.,-_+)',
  })
  newPassword!: string;
}
