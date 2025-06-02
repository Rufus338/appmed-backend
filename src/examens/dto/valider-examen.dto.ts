import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsEnum,
  IsArray,
  ValidateNested,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExamenType } from '../examens.entity';

export class ExamenComplementaireDto {
  @ApiPropertyOptional({ description: 'Titre de l’examen complémentaire' })
  @IsString()
  @MaxLength(100)
  titre!: string;

  @ApiPropertyOptional({
    enum: ExamenType,
    description: 'Type d’examen complémentaire',
  })
  @IsEnum(ExamenType)
  type!: ExamenType;

  @ApiPropertyOptional({ description: 'Description ou objet recherché' })
  @IsString()
  @MaxLength(200)
  description!: string;
}

export class OrdonnanceDto {
  @ApiPropertyOptional({ description: 'Nom du médicament' })
  @IsString()
  @MaxLength(100)
  nom!: string;
  @ApiPropertyOptional({ description: 'Forme galénique' })
  @IsString()
  forme!: string;

  @ApiPropertyOptional({ description: 'Dosage prescrit' })
  @IsString()
  dose!: string;

  @ApiPropertyOptional({ description: 'Fréquence d’administration' })
  @IsString()
  frequence!: string;

  @ApiPropertyOptional({ description: 'Durée du traitement' })
  @IsString()
  duree!: string;
}

export class ValiderExamenDto {
  @ApiPropertyOptional({ type: [String], description: 'Diagnostics confirmés' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @ApiPropertyOptional({ description: 'Prise en charge manuelle' })
  @IsOptional()
  @IsString()
  priseEnChargeManuelle?: string;

  @ApiPropertyOptional({
    type: [OrdonnanceDto],
    description: 'Ordonnance validée',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrdonnanceDto)
  ordonnanceValidee?: OrdonnanceDto[];

  @ApiPropertyOptional({
    type: [ExamenComplementaireDto],
    description: 'Examens complémentaires validés',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamenComplementaireDto)
  examensComplementairesValides?: ExamenComplementaireDto[];
}
