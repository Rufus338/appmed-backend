// 📁 src/staff/dto/create-staff.dto.ts
/**
 * 📋 CreateStaffDto - NOUVELLE VERSION (Workflow SIH)
 *
 * ✨ CHANGEMENTS MAJEURS (Phase 6):
 * - ❌ SUPPRIMÉ: prenom, nom, telephone, positionTitle, matricule, photoUrl, speciality
 * - ❌ SUPPRIMÉ: password (staff le crée lui-même à l'acceptation!)
 * - ✅ CONSERVÉ: email, roles[], departmentId
 *
 * RATIONALE:
 * - Admin ne rentre SEULEMENT que role + membership info
 * - Staff rentre ses données perso à l'acceptation (Identity)
 * - RGPD: staff contrôle ses données, pas l'admin
 *
 * WORKFLOW:
 * 1. Admin: POST /staff/invite {email, roles, departmentId}
 * 2. Staff: POST /staff/accept-invitation {token, password, terms}
 * 3. Staff: POST /staff/:membershipId/complete-identity {prenom, nom, phone, ...}
 */

import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsInt,
  ArrayNotEmpty,
  IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { StaffRole } from '../entities/membership-role.entity';

export class CreateStaffDto {
  @ApiProperty({
    description: 'Adresse email du staff à inviter (doit être unique)',
    example: 'jean.martin@hopital-central.com',
    format: 'email',
  })
  @IsNotEmpty({ message: 'Email requis' })
  @IsEmail({}, { message: 'Email invalide' })
  email!: string;

  @ApiProperty({
    description:
      'Rôles à assigner au staff dans cette structure (nouveau système SIH)',
    example: ['MEDECIN_SIMPLE'],
    isArray: true,
    enum: [
      'MEDECIN_SIMPLE',
      'MEDECIN_CHEF_SERVICE',
      'MEDECIN_SUPERVISEUR',
      'MEDECIN_STAGIAIRE',
      'INFIRMIER_SIMPLE',
      'INFIRMIER_CHEF',
      'INFIRMIER_SUPERVISEUR',
      'INFIRMIER_STAGIAIRE',
      'PHARMACIEN',
      'LABORANTIN',
      'SECRETAIRE',
      'ADMIN_HOPITAL',
    ],
  })
  @IsArray({ message: 'Rôles doit être un tableau' })
  @ArrayNotEmpty({ message: 'Au moins un rôle requis' })
  @IsEnum(StaffRole, {
    each: true,
    message: 'Rôle invalide',
  })
  roles!: StaffRole[];

  @ApiPropertyOptional({
    description: 'ID du département (optionnel)',
    example: 1,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Department ID doit être un nombre' })
  departmentId?: number;

  @ApiPropertyOptional({
    description:
      'ID de la structure (User). Défaut: depuis token admin (recommended)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID doit être UUID v4' })
  structureId?: string;

  @ApiPropertyOptional({
    description:
      'ID du département où inviter le staff (pour permission check). Defaut: aucun',
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  invitedToDepartmentId?: number;
}
