import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClinicalCriticalityLevel } from '../../clinical-context/enums/clinical-context.enums';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
  DiagnosisRole,
} from '../enums/clinical-diagnosis.enums';

/**
 * Diagnostic saisi dans un formulaire clinique (consultation, hospitalisation,
 * suivi, examen...). `label` est toujours requis : le texte du praticien ne
 * disparaît jamais, même si le mapping échoue.
 */
export class DiagnosisInputDto {
  @ApiProperty({ description: 'Libellé saisi par le praticien' })
  @IsString()
  @MaxLength(255)
  label!: string;

  @ApiPropertyOptional({ description: 'Identifiant du référentiel diagnostique' })
  @IsOptional()
  @IsInt()
  @Min(1)
  dictionaryId?: number;

  @ApiPropertyOptional({ description: 'Code CIM-10 (si connu côté client)' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  cim10Code?: string;

  @ApiPropertyOptional({ enum: DiagnosisRole, default: DiagnosisRole.PRINCIPAL })
  @IsOptional()
  @IsEnum(DiagnosisRole)
  role?: DiagnosisRole;

  @ApiPropertyOptional({ enum: DiagnosisCertainty })
  @IsOptional()
  @IsEnum(DiagnosisCertainty)
  certainty?: DiagnosisCertainty;

  @ApiPropertyOptional({ enum: DiagnosisClinicalStatus })
  @IsOptional()
  @IsEnum(DiagnosisClinicalStatus)
  clinicalStatus?: DiagnosisClinicalStatus;

  @ApiPropertyOptional({ enum: ClinicalCriticalityLevel })
  @IsOptional()
  @IsEnum(ClinicalCriticalityLevel)
  criticality?: ClinicalCriticalityLevel;

  @ApiPropertyOptional({ description: 'Précision clinique libre' })
  @IsOptional()
  @IsString()
  notes?: string;
}
