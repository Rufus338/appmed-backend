import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchDiagnosisDictionaryDto {
  @ApiPropertyOptional({ description: 'Terme de recherche (min 2 caractères)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Filtre catégorie / chapitre' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  @ApiPropertyOptional({ description: 'Inclure les entrées globales', default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeGlobal?: boolean;

  @ApiPropertyOptional({ description: 'Nombre max de résultats', default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
