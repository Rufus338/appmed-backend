import {
  IsEnum,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { TypeRemise } from '../remise.entity';

export class CreateRemiseDto {
  @IsEnum(TypeRemise)
  type!: TypeRemise;

  @IsNumber()
  @Min(0)
  valeur!: number;

  @IsOptional()
  @IsString()
  motif?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

