import {
  IsArray,
  IsNotEmpty,
  ValidateNested,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MedicamentDto } from './medicament.dto';

export class CreateOrdonnanceDto {
  @IsOptional()
  @IsNumber()
  consultationId?: number;

  @IsOptional()
  @IsNumber()
  patientId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedicamentDto)
  medicaments!: MedicamentDto[];

  @IsOptional()
  @IsString()
  remarques?: string;

  // Contexte hospitalisation (optionnel si consultationId présent)
  @IsOptional()
  @IsNumber()
  hospitalizationId?: number;

  @IsOptional()
  estExterne?: boolean;

  @IsOptional()
  @IsString()
  sourceExterne?: string;

  // ========================================
  // Protocole thérapeutique appliqué (préremplissage)
  // ========================================
  @IsOptional()
  @IsNumber()
  protocolId?: number;

  @IsOptional()
  @IsNumber()
  protocolVersion?: number;

  @IsOptional()
  @IsObject()
  protocolSnapshot?: Record<string, any>;
}
