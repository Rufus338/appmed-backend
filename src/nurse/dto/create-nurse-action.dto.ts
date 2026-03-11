import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
  IsInt,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { NurseActionType, NurseActionStatus, NurseActionPriority } from '../nurse-action.entity';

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
}
