import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsInt, IsEnum, IsBooleanString } from 'class-validator';
import { Type } from 'class-transformer';
import { GetListDto } from '../../common/dto/get-list.dto';
import { NiveauUrgence } from '../consultation.entity';

export class GetConsultationsDto extends GetListDto {
  @ApiPropertyOptional({ description: 'Filtrer par validation' })
  @IsOptional()
  @IsBooleanString()
  isValidated?: string;

  @ApiPropertyOptional({ description: 'Filtrer par statut' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Filtrer par patient' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  @ApiPropertyOptional({ description: 'Filtrer par médecin (membership ID UUID)' })
  @IsOptional()
  @IsString()
  medecinMembershipId?: string;

  @ApiPropertyOptional({ description: 'Filtrer par niveau d\'urgence', enum: NiveauUrgence })
  @IsOptional()
  @IsEnum(NiveauUrgence)
  niveauUrgence?: NiveauUrgence;

  @ApiPropertyOptional({ description: 'Date de début (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Date de fin (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Filtrer par diagnostic' })
  @IsOptional()
  @IsString()
  diagnostic?: string;

  @ApiPropertyOptional({ description: 'Filtrer par service/département' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;
}










