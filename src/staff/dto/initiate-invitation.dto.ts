import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsArray,
  ArrayNotEmpty,
  IsNumber,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffRole } from '../entities/membership-role.entity';

/**
 * DTO for initiating invitation (Step 1: Admin creates invitation)
 * Used in: POST /api/staff/verify-invitation
 *
 * Lean invitation payload:
 * - email
 * - roles[]
 * - optional departmentId
 *
 * Validation:
 * - Email format validation
 * - Roles: non-empty array
 * - DepartmentId: optional number
 *
 * Security:
 * - Email validation prevents invalid data
 */
export class InitiateInvitationDto {
  @ApiProperty({
    description: 'Email du staff à inviter',
    example: 'jean.martin@hopital.be',
  })
  @IsNotEmpty({ message: 'Email requis' })
  @IsEmail({}, { message: 'Email invalide' })
  email!: string;

  @ApiProperty({
    description: 'Rôles à assigner au membre invité',
    example: ['MEDECIN'],
    enum: StaffRole,
    isArray: true,
  })
  @IsArray({ message: 'Les rôles doivent être un tableau' })
  @ArrayNotEmpty({ message: 'Au moins un rôle doit être assigné' })
  @IsEnum(StaffRole, {
    each: true,
    message: 'Un ou plusieurs rôles sont invalides',
  })
  roles!: StaffRole[];

  @ApiPropertyOptional({
    description: 'Department ID (optionnel)',
    example: 1,
  })
  @IsOptional()
  @IsNumber({}, { message: 'DepartmentId doit être un nombre' })
  departmentId?: number;
}
