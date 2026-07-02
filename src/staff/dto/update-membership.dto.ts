/**
 * 📁 src/staff/dto/update-membership.dto.ts
 * 🔐 Permission: ADMIN_HOPITAL or MEDECIN_DIRECTEUR ONLY
 *
 * ✅ Données modifiables par les admins:
 * - Titre du poste (positionTitle)
 * - Matricule (matricule)
 * - Département (departmentId)
 * - Statut d'affectation (status: ACTIVE, SUSPENDED, TERMINATED, PENDING)
 * - Dates d'affectation (startDate, endDate)
 *
 * ❌ JAMAIS:
 * - Identity fields (nom, téléphone, photo - c'est la responsabilité de l'utilisateur)
 * - Email
 * - Role assignments (géré via /assign-role endpoint séparé)
 */

import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsEnum,
  Length,
  IsInt,
} from 'class-validator';
import { MembershipStatus } from '../entities/staff-membership.entity';

export class UpdateMembershipDto {
  @ApiPropertyOptional({
    description: 'Titre/poste occupé dans la structure',
    example: 'Médecin Généraliste',
    minLength: 2,
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @Length(2, 150)
  positionTitle?: string;

  @ApiPropertyOptional({
    description: 'Numéro de matricule dans la structure',
    example: 'MAT-2024-001',
    minLength: 2,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  matricule?: string;

  @ApiPropertyOptional({
    description: "ID du département assigné (null pour effacer l'assignation)",
    example: 1,
    type: 'integer',
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => {
    // null/undefined/'' → null (effacer le département)
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isNaN(num) ? value : num;
  })
  @IsInt({ message: 'departmentId doit être un nombre entier' })
  departmentId?: number | null;

  @ApiPropertyOptional({
    description: "Statut d'affectation",
    enum: MembershipStatus,
    example: 'ACTIVE',
  })
  @IsOptional()
  @Type(() => String)
  @IsEnum(MembershipStatus, { message: 'Statut invalide' })
  status?: MembershipStatus;

  @ApiPropertyOptional({
    description: "Date de début d'affectation (ISO 8601)",
    example: '2024-01-15',
    format: 'date',
  })
  @IsOptional()
  @Type(() => String)
  startDate?: string;

  @ApiPropertyOptional({
    description: "Date de fin d'affectation (ISO 8601)",
    example: '2024-12-31',
    format: 'date',
  })
  @IsOptional()
  @Type(() => String)
  endDate?: string;
}
