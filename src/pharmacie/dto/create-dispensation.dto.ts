import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsArray,
  ValidateNested,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';

export class LigneDispensationDto {
  @IsNotEmpty()
  @IsNumber()
  medicamentId!: number;

  @IsNotEmpty()
  @IsNumber()
  quantitePrescrite!: number;

  @IsOptional()
  @IsString()
  posologie?: string;

  @IsOptional()
  @IsString()
  duree?: string;
}

export class CreateDispensationDto {
  @IsNotEmpty()
  @IsNumber()
  patientId!: number;

  @IsOptional()
  @IsNumber()
  ordonnanceId?: number;

  @IsOptional()
  @IsNumber()
  consultationId?: number;

  @IsOptional()
  @IsNumber()
  hospitalizationId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneDispensationDto)
  lignes!: LigneDispensationDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}

