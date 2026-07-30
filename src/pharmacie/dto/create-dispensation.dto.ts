import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsArray,
  ValidateNested,
  IsString,
  IsBoolean,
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
  @IsOptional()
  @IsNumber()
  patientId?: number;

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

  @IsOptional()
  @IsString()
  nomClient?: string;

  @IsOptional()
  @IsString()
  telephoneClient?: string;

  /** Ordonnance externe */
  @IsOptional()
  @IsBoolean()
  estOrdonnanceExterne?: boolean;

  /** Source de l'ordonnance externe (ex: "Hôpital Central", "Clinique X") */
  @IsOptional()
  @IsString()
  sourceExterne?: string;
}

