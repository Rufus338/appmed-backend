import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DiagnosisDictionarySource } from '../diagnosis-dictionary.entity';

export class CreateDiagnosisDictionaryDto {
  @ApiProperty({ description: 'Libellé canonique (ex: Paludisme à Plasmodium falciparum)' })
  @IsString()
  @MaxLength(255)
  label!: string;

  @ApiPropertyOptional({ description: 'Code mnémonique stable (ex: PALUDISME)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  code?: string;

  @ApiPropertyOptional({ description: 'Code CIM-10 (ex: B50.9)' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  cim10Code?: string;

  @ApiPropertyOptional({ description: 'Code parent CIM-10 (ex: B50)' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  cim10Parent?: string;

  @ApiPropertyOptional({ description: "Synonymes d'écriture", type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  synonymes?: string[];

  @ApiPropertyOptional({ description: 'Catégorie clinique / chapitre CIM-10' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  @ApiPropertyOptional({ description: 'Maladie chronique', default: false })
  @IsOptional()
  @IsBoolean()
  estChronique?: boolean;

  @ApiPropertyOptional({ description: 'Maladie sous surveillance', default: false })
  @IsOptional()
  @IsBoolean()
  estSurveillance?: boolean;

  @ApiPropertyOptional({ description: "Ordre d'affichage" })
  @IsOptional()
  @IsInt()
  @Min(0)
  ordre?: number;

  @ApiPropertyOptional({ description: 'Actif/inactif', default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Version du référentiel (ex: CIM10-2019-FR)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  referenceVersion?: string;

  @ApiPropertyOptional({ enum: DiagnosisDictionarySource })
  @IsOptional()
  @IsEnum(DiagnosisDictionarySource)
  source?: DiagnosisDictionarySource;
}
