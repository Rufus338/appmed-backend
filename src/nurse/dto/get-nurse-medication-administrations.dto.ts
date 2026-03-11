import { IsOptional, IsEnum, IsDateString, IsInt, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { MedicationAdministrationStatus } from '../nurse-medication-administration.entity';

export class GetNurseMedicationAdministrationsDto extends PaginationQueryDto {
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
  nurseMembershipId?: string;

  @ApiPropertyOptional({
    description: "Filtrer par ID de l'ordonnance",
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  ordonnanceId?: number;

  @ApiPropertyOptional({
    description: "Filtrer par statut d'administration",
    enum: MedicationAdministrationStatus,
  })
  @IsOptional()
  @IsEnum(MedicationAdministrationStatus)
  statut?: MedicationAdministrationStatus;

  @ApiPropertyOptional({
    description: 'Date de début pour le filtrage',
    example: '2024-01-01',
  })
  @IsOptional()
  @IsDateString()
  dateDebut?: string;

  @ApiPropertyOptional({
    description: 'Date de fin pour le filtrage',
    example: '2024-01-31',
  })
  @IsOptional()
  @IsDateString()
  dateFin?: string;
}
