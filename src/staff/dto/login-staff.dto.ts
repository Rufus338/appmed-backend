// 📁 src/staff/dto/login-staff.dto.ts
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginStaffDto {
  @ApiProperty({
    description: 'Adresse email du membre du staff',
    example: 'dr.dupont@hopital.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Mot de passe du membre du staff',
    example: 'MedecinPass123',
  })
  @IsNotEmpty()
  @IsString()
  password!: string;
}
