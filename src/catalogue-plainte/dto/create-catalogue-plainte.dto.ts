import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCataloguePlainteDto {
  @ApiProperty({ description: 'Libellé de la plainte (ex: Céphalée frontale)' })
  @IsString()
  @MaxLength(255)
  label!: string;

  @ApiPropertyOptional({ description: 'Code stable (ex: CEPHALEE)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  code?: string;

  @ApiPropertyOptional({ description: "Synonymes d'écriture", type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  synonymes?: string[];

  @ApiPropertyOptional({ description: 'Catégorie clinique' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  @ApiPropertyOptional({ description: "Ordre d'affichage" })
  @IsOptional()
  @IsInt()
  @Min(0)
  ordre?: number;

  @ApiPropertyOptional({ description: 'Actif/inactif', default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
