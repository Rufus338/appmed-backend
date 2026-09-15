import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchCataloguePlainteDto {
  @ApiPropertyOptional({ description: 'Terme de recherche (min 2 caractères)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Filtre catégorie' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  /**
   * Plafond haut (200) pour permettre le listing d'administration ; la
   * recherche d'autocomplétion est re-clampée à 50 côté service.
   */
  @ApiPropertyOptional({ description: 'Nombre max de résultats', default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
