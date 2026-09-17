import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DiagnosisEncounterType } from '../enums/clinical-diagnosis.enums';

export class QueryClinicalDiagnosesDto {
  @ApiPropertyOptional({ enum: DiagnosisEncounterType })
  @IsOptional()
  @IsEnum(DiagnosisEncounterType)
  encounterType?: DiagnosisEncounterType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  encounterId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  patientId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  hospitalizationId?: number;
}
