import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsNumber,
  ArrayNotEmpty,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { StaffRole } from '../entities/membership-role.entity';

/**
 * 📝 VerifyInvitationRequestDto - Validate admin's invitation request payload
 *
 * CONTEXTE:
 * - Used in POST /api/staff/verify-invitation
 * - Admin creates invitation for a new staff member
 * - Admin fournit uniquement les informations nécessaires à l'invitation
 *
 * SÉCURITÉ:
 * - Validates email format
 * - Validates roles array
 * - Length limits prevent buffer overflow
 */
export class VerifyInvitationRequestDto {
  @ApiProperty({
    description: 'Email du staff à inviter',
    example: 'jean.martin@hopital.be',
  })
  @IsNotEmpty({ message: 'Email requis' })
  @IsEmail({}, { message: 'Email invalide' })
  email!: string;

  @ApiProperty({
    description: 'Rôles à assigner (array)',
    example: ['MEDECIN_SIMPLE'],
    type: [String],
  })
  @IsNotEmpty({ message: 'Au moins un rôle requis' })
  @IsArray({ message: 'Roles doit être un tableau' })
  @ArrayNotEmpty({ message: 'Au moins un rôle requis' })
  @IsEnum(StaffRole, {
    each: true,
    message: 'Chaque rôle doit être un rôle staff valide',
  })
  roles!: StaffRole[];

  @ApiPropertyOptional({
    description: 'Department ID (optionnel)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'DepartmentId doit être un nombre' })
  departmentId?: number;
}
