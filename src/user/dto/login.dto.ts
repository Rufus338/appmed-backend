import { IsEmail, IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ description: 'Adresse e-mail utilisée pour la connexion' })
  @IsNotEmpty()
  @IsEmail()
  readonly email!: string;

  @ApiProperty({ description: 'Mot de passe' })
  @IsNotEmpty()
  @IsString()
  readonly password!: string;
}
