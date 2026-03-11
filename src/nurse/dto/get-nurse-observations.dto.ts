import {
  IsOptional,
  IsEnum,
  IsNumber,
  IsDateString,
  IsBoolean,
  IsUUID,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { ObservationParameterType } from '../nurse-observation.entity';

export class GetNurseObservationsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrer par ID du patient',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  patientId?: number;

  @ApiPropertyOptional({
    description: "Filtrer par ID du membership de l'infirmier",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID()
  nurseMembershipId?: string;

  @ApiPropertyOptional({
    description: 'Filtrer par type de paramètre',
    enum: ObservationParameterType,
  })
  @IsOptional()
  @IsEnum(ObservationParameterType)
  parametre?: ObservationParameterType;

  @ApiPropertyOptional({
    description: 'Filtrer par valeurs anormales uniquement',
    example: true,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isAbnormal?: boolean;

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
