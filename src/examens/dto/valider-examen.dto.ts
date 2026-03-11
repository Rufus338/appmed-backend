import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsArray,
} from 'class-validator';

/**
 * DTO pour la validation d'examen simplifié
 */
export class ValiderExamenDto {
  @ApiPropertyOptional({ type: [String], description: 'Diagnostics confirmés' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @ApiPropertyOptional({ description: 'Prise en charge' })
  @IsOptional()
  @IsString()
  priseEnCharge?: string;
}
