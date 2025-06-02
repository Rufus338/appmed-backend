// 📁 src/staff/dto/login-staff.dto.ts
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginStaffDto {
  @IsEmail()
  email!: string;

  @IsNotEmpty()
  @IsString()
  password!: string;
}