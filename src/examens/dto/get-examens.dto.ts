import { IsOptional, IsEnum, IsString, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamenType, ExamenNature, ExamenStatus } from '../examens.entity';
import { GetListDto } from '../../common/dto/get-list.dto';

export class GetExamensDto extends GetListDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  consultationId?: number;

  @IsOptional()
  @IsEnum(ExamenType)
  type?: ExamenType;

  @IsOptional()
  @IsEnum(ExamenNature)
  nature?: ExamenNature;

  @IsOptional()
  @IsString()
  dateDebut?: string;

  @IsOptional()
  @IsString()
  dateFin?: string;

  @IsOptional()
  @IsEnum(ExamenStatus)
  status?: ExamenStatus;
}
