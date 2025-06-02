import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateOrdonnanceDto {
  @ApiPropertyOptional({ example: 'Amoxicilline' })
  @IsOptional()
  @IsString()
  nom?: string;

  @ApiPropertyOptional({ example: 'gélule' })
  @IsOptional()
  @IsString()
  forme?: string;

  @ApiPropertyOptional({ example: '500mg' })
  @IsOptional()
  @IsString()
  dose?: string;

  @ApiPropertyOptional({ example: '3 fois/jour' })
  @IsOptional()
  @IsString()
  frequence?: string;

  @ApiPropertyOptional({ example: '7 jours' })
  @IsOptional()
  @IsString()
  duree?: string;
}
