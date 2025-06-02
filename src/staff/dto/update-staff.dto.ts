// 📁 src/staff/dto/update-staff.dto.ts
import { IsEmail, IsOptional, IsString, IsEnum } from 'class-validator';
import { StaffRole } from '../staff.entity';

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  nom?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role?: StaffRole;
}
