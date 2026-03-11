import {
  IsOptional,
  IsEnum,
  IsDateString,
  IsBoolean,
  IsInt,
  IsUUID,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import {
  NurseActionType,
  NurseActionStatus,
  NurseActionPriority,
} from '../nurse-action.entity';

export class GetNurseActionsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrer par ID du patient',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  @ApiPropertyOptional({
    description: "Filtrer par ID du membership de l'infirmier",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID()
  staffMembershipId?: string;

  @ApiPropertyOptional({
    description: "Filtrer par type d'action",
    enum: NurseActionType,
  })
  @IsOptional()
  @IsEnum(NurseActionType)
  typeAction?: NurseActionType;

  @ApiPropertyOptional({
    description: 'Filtrer par statut',
    enum: NurseActionStatus,
  })
  @IsOptional()
  @IsEnum(NurseActionStatus)
  statut?: NurseActionStatus;

  @ApiPropertyOptional({
    description: 'Filtrer par priorité',
    enum: NurseActionPriority,
  })
  @IsOptional()
  @IsEnum(NurseActionPriority)
  priority?: NurseActionPriority;

  @ApiPropertyOptional({
    description: 'Filtrer par actions urgentes',
    example: true,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isUrgent?: boolean;

  @ApiPropertyOptional({
    description: 'Filtrer par actions nécessitant un suivi',
    example: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  needsFollowUp?: boolean;

  @ApiPropertyOptional({
    description: 'Date de début pour la recherche',
    example: '2024-01-01',
  })
  @IsOptional()
  @IsDateString()
  dateDebut?: string;

  @ApiPropertyOptional({
    description: 'Date de fin pour la recherche',
    example: '2024-01-31',
  })
  @IsOptional()
  @IsDateString()
  dateFin?: string;

  @ApiPropertyOptional({
    description: "Filtrer par lieu d'action",
    example: 'Chambre 101',
  })
  @IsOptional()
  lieu?: string;

  @ApiPropertyOptional({
    description: 'Recherche dans la description',
    example: 'toilette',
  })
  @IsOptional()
  searchDescription?: string;

  @ApiPropertyOptional({
    description: 'Filtrer par durée minimale (minutes)',
    example: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  dureeMin?: number;

  @ApiPropertyOptional({
    description: 'Filtrer par durée maximale (minutes)',
    example: 120,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  dureeMax?: number;

  @ApiPropertyOptional({
    description: 'Filtrer par actions avec complications',
    example: true,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  hasComplications?: boolean;

  @ApiPropertyOptional({
    description: 'Date de suivi début',
    example: '2024-01-01',
  })
  @IsOptional()
  @IsDateString()
  followUpDateDebut?: string;

  @ApiPropertyOptional({
    description: 'Date de suivi fin',
    example: '2024-01-31',
  })
  @IsOptional()
  @IsDateString()
  followUpDateFin?: string;
}
