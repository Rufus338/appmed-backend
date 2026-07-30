import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
  IsInt,
  IsBoolean,
  IsObject,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { NurseActionType, NurseActionStatus, NurseActionPriority, ContexteActe } from '../nurse-action.entity';

export class CreateNurseActionDto {
  @ApiProperty({
    description: 'ID du patient',
    example: 1,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  patientId!: number;

  @ApiProperty({
    description: "Type d'action infirmière",
    enum: NurseActionType,
    example: NurseActionType.CARE,
  })
  @IsNotEmpty()
  @IsEnum(NurseActionType)
  typeAction!: NurseActionType;

  @ApiProperty({
    description: "Description détaillée de l'action",
    example: 'Toilette complète du patient avec changement de pansement',
  })
  @IsNotEmpty()
  @IsString()
  description!: string;

  @ApiProperty({
    description: "Date et heure prévue pour l'action",
    example: '2024-01-15T10:30:00.000Z',
  })
  @IsNotEmpty()
  @IsDateString()
  dateTime!: string;

  @ApiPropertyOptional({
    description: "Statut de l'action",
    enum: NurseActionStatus,
    default: NurseActionStatus.PENDING,
  })
  @IsOptional()
  @IsEnum(NurseActionStatus)
  statut?: NurseActionStatus = NurseActionStatus.PENDING;

  @ApiPropertyOptional({
    description: 'Remarques additionnelles',
    example: 'Patient coopératif, aucune difficulté particulière',
  })
  @IsOptional()
  @IsString()
  remarques?: string;

  @ApiPropertyOptional({
    description: 'Complications observées',
    example: 'Légère rougeur autour du pansement',
  })
  @IsOptional()
  @IsString()
  complications?: string;

  @ApiPropertyOptional({
    description: 'Durée estimée en minutes',
    example: 30,
    minimum: 1,
    maximum: 480,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(480) // Maximum 8 heures
  dureeMinutes?: number;

  @ApiPropertyOptional({
    description: 'Priorité de l\'action',
    enum: NurseActionPriority,
    default: NurseActionPriority.NORMAL,
  })
  @IsOptional()
  @IsEnum(NurseActionPriority)
  priority?: NurseActionPriority = NurseActionPriority.NORMAL;

  @ApiPropertyOptional({
    description: 'Indique si l\'action est urgente',
    example: false,
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isUrgent?: boolean = false;

  @ApiPropertyOptional({
    description: 'Indique si l\'action nécessite un suivi',
    example: false,
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  needsFollowUp?: boolean = false;

  @ApiPropertyOptional({
    description: 'Lieu où l\'action a été effectuée',
    example: 'Chambre 12, Box urgences',
  })
  @IsOptional()
  @IsString()
  lieu?: string;

  @ApiPropertyOptional({
    description: 'Matériel utilisé pour l\'action',
    example: 'Sparadrap, compresses stériles',
  })
  @IsOptional()
  @IsString()
  materielUtilise?: string;

  // === v5.8.0 : Contexte de l'acte ===
  @ApiPropertyOptional({
    description: 'Contexte de l\'acte infirmier',
    enum: ContexteActe,
    default: ContexteActe.LIBRE,
  })
  @IsOptional()
  @IsEnum(ContexteActe)
  contexte?: ContexteActe = ContexteActe.LIBRE;

  @ApiPropertyOptional({
    description: 'ID de la consultation liée (si contexte = CONSULTATION)',
    example: 42,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  consultationId?: number;

  @ApiPropertyOptional({
    description: 'ID de l\'hospitalisation liée (si contexte = HOSPITALISATION)',
    example: 15,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  hospitalizationId?: number;

  // === v5.8.0 : Métadonnées spécialisées par type d'acte ===
  @ApiPropertyOptional({
    description: 'Métadonnées spécifiques au type d\'acte (médicament, dose, voie, dispositif, etc.)',
    example: {
      medicament: 'Paracétamol',
      dose: '500mg',
      voie: 'ORALE',
    },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
