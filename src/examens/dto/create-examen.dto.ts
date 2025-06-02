import {
  IsString,
  IsIn,
  IsOptional,
  IsInt,
  MinLength,
  ValidateNested,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ExamenType } from '../examens.entity';

export class ExamenComplementaireValideDto {
  @ApiProperty() @IsString() titre!: string;
  @ApiProperty({ enum: ExamenType })
  @IsIn(Object.values(ExamenType))
  type!: ExamenType;
  @ApiProperty() @IsString() description!: string;
}

export class OrdonnanceValideeDto {
  @ApiProperty() @IsString() nom!: string;
  @ApiProperty() @IsString() forme!: string;
  @ApiProperty() @IsString() dose!: string;
  @ApiProperty() @IsString() frequence!: string;
  @ApiProperty() @IsString() duree!: string;
}

export class CreateExamenDto {
  @ApiProperty({ example: 5, description: 'ID de la consultation concernée' })
  @Type(() => Number)
  @IsInt()
  consultationId!: number;

  @ApiProperty({
    example: ExamenType.LABO,
    enum: ExamenType,
    description: 'Type global de l’examen',
  })
  @IsIn(Object.values(ExamenType))
  type!: ExamenType;

  @ApiProperty({ example: 'Hématologie', description: 'Nature spécifique' })
  @IsString()
  @MinLength(2)
  nature!: string;

  @ApiProperty({ example: 'CRP', description: 'Élément exact recherché' })
  @IsString()
  @MinLength(2)
  elementRecherche!: string;

  @ApiProperty({ example: 'Analyse sanguine de routine', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'Résultat: CRP à 25mg/L', required: false })
  @IsOptional()
  @IsString()
  resultats?: string;

  @ApiProperty({ example: 'uploads/analyses/crp_26-04.pdf', required: false })
  @IsOptional()
  @IsString()
  fichier?: string;

  @ApiProperty({
    required: false,
    description: 'Interprétation IA brute',
    type: Object,
  })
  @IsOptional()
  interpretationIA?: any;

  @ApiProperty({
    required: false,
    description: 'Diagnostics confirmés',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, description: 'Prise en charge manuelle' })
  @IsOptional()
  @IsString()
  priseEnChargeManuelle?: string;

  @ApiProperty({
    required: false,
    description: 'Examens complémentaires validés',
    type: [ExamenComplementaireValideDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamenComplementaireValideDto)
  examensComplementairesValides?: ExamenComplementaireValideDto[];

  @ApiProperty({
    required: false,
    description: 'Ordonnance validée',
    type: [OrdonnanceValideeDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrdonnanceValideeDto)
  ordonnanceValidee?: OrdonnanceValideeDto[];
}
