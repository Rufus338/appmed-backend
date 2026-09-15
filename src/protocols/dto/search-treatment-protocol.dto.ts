import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchTreatmentProtocolDto {
  @ApiPropertyOptional({ description: 'Terme de recherche' })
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
   * recherche est re-clampée à 50 côté service.
   */
  @ApiPropertyOptional({ description: 'Nombre max de résultats', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
