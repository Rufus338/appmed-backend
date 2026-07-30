import { PartialType } from '@nestjs/swagger';
import { CreateNurseActionDto } from './create-nurse-action.dto';
import {
  IsOptional,
  IsEnum,
  IsString,
  IsBoolean,
  IsDateString,
} from 'class-validator';
import { NurseActionPriority } from '../nurse-action.entity';

export class UpdateNurseActionDto extends PartialType(CreateNurseActionDto) {
  @IsOptional()
  @IsEnum(NurseActionPriority)
  priority?: NurseActionPriority;

  @IsOptional()
  @IsBoolean()
  isUrgent?: boolean;

  @IsOptional()
  @IsBoolean()
  needsFollowUp?: boolean;

  @IsOptional()
  @IsDateString()
  heureDebut?: string;

  @IsOptional()
  @IsDateString()
  heureFin?: string;

  @IsOptional()
  @IsDateString()
  followUpDate?: string;

  @IsOptional()
  @IsString()
  lieu?: string;

  @IsOptional()
  @IsString()
  materielUtilise?: string;
}
