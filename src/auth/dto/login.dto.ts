import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'test@hopital.com' })
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(255) // ✅ ÉLEVÉE #5: Limiter longueur email
  email!: string;

  @ApiProperty({ example: 'Motdepasse123' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(128) // ✅ ÉLEVÉE #5: Limiter longueur password (protection DoS)
  password!: string;
}
