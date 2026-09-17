import { IsEnum, IsIn, IsOptional, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { AnalyticsQueryDto } from './analytics-query.dto';

export enum AnalyticsExportKind {
  KPI = 'KPI',
  DISTRIBUTION = 'DISTRIBUTION',
  CROSSTAB = 'CROSSTAB',
  TIMESERIES = 'TIMESERIES',
}

/** Au MVP : CSV uniquement. XLSX/PDF passeraient par la file Bull (palier 5). */
export enum AnalyticsExportFormat {
  CSV = 'CSV',
}

export class AnalyticsExportDto extends AnalyticsQueryDto {
  @ApiPropertyOptional({ enum: AnalyticsExportKind, default: AnalyticsExportKind.DISTRIBUTION })
  @IsOptional()
  @IsEnum(AnalyticsExportKind)
  kind?: AnalyticsExportKind;

  @ApiPropertyOptional({ enum: AnalyticsExportFormat, default: AnalyticsExportFormat.CSV })
  @IsOptional()
  @IsIn([AnalyticsExportFormat.CSV])
  format?: AnalyticsExportFormat;

  @ApiPropertyOptional({
    description:
      'Pseudonymiser les identifiants directs (les exports agrégés n’en contiennent jamais)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  pseudonymize?: boolean;
}
