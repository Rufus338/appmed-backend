import { IsOptional, IsString, IsArray, ValidateNested, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamenStatus, ResultatStructure } from '../examens.entity';

export class FichierResultatDto {
  @IsString()
  nom!: string;

  @IsString()
  chemin!: string;

  @IsEnum(['PDF', 'IMAGE', 'DOCUMENT'])
  type!: 'PDF' | 'IMAGE' | 'DOCUMENT';

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateExamenResultatsDto {
  @IsOptional()
  @IsString()
  resultats?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  resultatsStructures?: ResultatStructure;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FichierResultatDto)
  fichiersResultats?: FichierResultatDto[];

  @IsOptional()
  @IsEnum(ExamenStatus)
  status?: ExamenStatus;

  @IsOptional()
  @IsString()
  notesInfirmieres?: string;
}

