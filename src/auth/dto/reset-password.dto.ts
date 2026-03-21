import { IsString, MaxLength, MinLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(500) // ✅ MOYENNE #11: Limiter longueur token (protection DoS)
  token!: string;

  @ApiProperty()
  @IsString()
  @MinLength(12, {
    message: 'Le mot de passe doit contenir au moins 12 caractères',
  })
  @MaxLength(128, {
    message: 'Le mot de passe ne peut pas dépasser 128 caractères',
  }) // ✅ MOYENNE #11: Limiter longueur password
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#.,\-_+])[A-Za-z\d@$!%*?&#.,\-_+]+$/, {
    message:
      'Le mot de passe doit contenir au moins 12 caractères, incluant une majuscule, une minuscule, un chiffre et un caractère spécial (@$!%*?&#.,\-_+)',
  })
  newPassword!: string;
}
