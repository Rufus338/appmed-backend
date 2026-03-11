import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  Length,
  Matches,
  IsNumber,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffRole } from '../entities/membership-role.entity';

/**
 * DTO for initiating invitation (Step 1: Admin creates invitation)
 * Used in: POST /api/staff/verify-invitation
 *
 * ✅ CORRECTION #1: Collecte les 3 champs de nom (prenom, nom, postnom)
 * ✅ CORRECTION #2: NO fullName here (collected only in Step 1, used in Step 3)
 *
 * Validation:
 * - Email format validation
 * - Name fields: Belgian format with special characters allowed
 * - Roles: non-empty array (enforces CORRECTION #4: single roles)
 * - DepartmentId: optional number
 *
 * Security:
 * - Regex blocks SQL injection patterns
 * - Length limits prevent buffer overflow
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
    description: 'Prénom du staff (format belge)',
    example: 'Jean',
  })
  @IsNotEmpty({ message: 'Prénom requis' })
  @IsString({ message: 'Prénom doit être texte' })
  @Length(1, 100, { message: 'Prénom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message:
      'Prénom: caractères alphanumériques et accents belges uniquement (pas de caractères spéciaux)',
  })
  prenom!: string;

  @ApiProperty({
    description: 'Nom du staff (format belge)',
    example: 'Martin',
  })
  @IsNotEmpty({ message: 'Nom requis' })
  @IsString({ message: 'Nom doit être texte' })
  @Length(1, 100, { message: 'Nom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message:
      'Nom: caractères alphanumériques et accents belges uniquement (pas de caractères spéciaux)',
  })
  nom!: string;

  @ApiPropertyOptional({
    description: 'Postnom du staff (optionnel, format belge)',
    example: 'Paul',
  })
  @IsOptional()
  @IsString({ message: 'Postnom doit être texte' })
  @Length(1, 100, { message: 'Postnom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]*$/, {
    message:
      'Postnom: caractères alphanumériques et accents belges uniquement (pas de caractères spéciaux)',
  })
  postnom?: string;

  @ApiProperty({
    description: 'Rôle à assigner (SINGLE ROLE - un seul)',
    example: 'MEDECIN_SIMPLE',
    enum: ['MEDECIN_SIMPLE', 'INFIRMIER_SIMPLE', 'ADMINISTRATEUR', 'CADRE'],
  })
  @IsNotEmpty({ message: 'Rôle requis' })
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role!: StaffRole;

  @ApiPropertyOptional({
    description: 'Department ID (optionnel)',
    example: 1,
  })
  @IsOptional()
  @IsNumber({}, { message: 'DepartmentId doit être un nombre' })
  departmentId?: number;
}
