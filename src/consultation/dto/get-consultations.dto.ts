// src/consultation/dto/get-consultations.dto.ts
import {
  IsOptional,
  IsInt,
  IsString,
  IsBooleanString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { GetListDto } from '../../common/dto/get-list.dto';

export class GetConsultationsDto extends GetListDto {
  @IsOptional()
  @IsBooleanString()
  isValidated?: string;

  @IsOptional()
  @IsString()
  status?: string; // ex: 'pending', 'validated'

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;
}
