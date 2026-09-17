import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BackfillSource } from '../clinical-diagnosis-backfill.service';

export const BACKFILL_SOURCES: BackfillSource[] = [
  'HOSPITALIZATION_FOLLOWUP',
  'CONSULTATION',
  'EXAMEN',
  'DOSSIER_MEDICAL',
  'ACTE_CHIRURGICAL',
  'HOSPITALIZATION_ADMISSION_REASON',
];

export class BackfillDiagnosesDto {
  @ApiProperty({ enum: BACKFILL_SOURCES })
  @IsIn(BACKFILL_SOURCES)
  source!: BackfillSource;

  @ApiPropertyOptional({ description: 'Traitement à blanc (aucune écriture)', default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  dryRun?: boolean;

  @ApiPropertyOptional({ description: 'Taille des lots', default: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  batchSize?: number;
}
