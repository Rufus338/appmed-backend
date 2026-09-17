import { IsEnum, IsOptional, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ResearchExportFormat,
  ResearchExportLevel,
} from '../enums/research.enums';

export class CreateResearchExportDto {
  @ApiPropertyOptional({
    enum: ResearchExportLevel,
    default: ResearchExportLevel.AGGREGATED_ONLY,
  })
  @IsOptional()
  @IsEnum(ResearchExportLevel)
  level?: ResearchExportLevel;

  @ApiPropertyOptional({ enum: ResearchExportFormat, default: ResearchExportFormat.CSV })
  @IsOptional()
  @IsEnum(ResearchExportFormat)
  format?: ResearchExportFormat;

  @ApiPropertyOptional({ description: 'Seuil k-anonymat (>= 5)', default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(50)
  minCellSize?: number;

  @ApiPropertyOptional({ description: 'Identifiant du run à exporter' })
  @IsOptional()
  runId?: string;
}
