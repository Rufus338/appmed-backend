import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsEnum, IsNumber, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { ScoresCliniquesDto } from './scores-cliniques.dto';
import { DiagnosisInputDto } from '../../clinical-diagnosis/dto/diagnosis-input.dto';
import { ComplaintInputDto } from '../../clinical-complaint/dto/complaint-input.dto';

export enum ConsultationOutcome {
  GUERISON = 'GUERISON',
  AMELIORATION = 'AMELIORATION',
  STABILISATION = 'STABILISATION',
  AGGRAVATION = 'AGGRAVATION',
  DECES = 'DECES',
  TRANSFERT = 'TRANSFERT',
  ABANDON = 'ABANDON'
}

export enum NiveauUrgence {
  NON_PRECISE = 'NON_PRECISE',
  FAIBLE = 'FAIBLE',
  MODEREE = 'MODEREE',
  ELEVEE = 'ELEVEE',
  CRITIQUE = 'CRITIQUE'
}

export class ValiderConsultationDto {
  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  isValidated?: boolean;

  @ApiProperty({ required: false, example: '2024-01-15T10:30:00Z' })
  @IsOptional()
  dateValidation?: Date;

  @ApiProperty({ required: false, example: 'Pneumonie communautaire confirmée', description: 'Hypothèse diagnostique' })
  @IsOptional()
  @IsString()
  hypotheseDiagnostique?: string; // ✅ RENOMMÉ : diagnosticsConfirmes → hypotheseDiagnostique

  @ApiProperty({ required: false, example: 'Antibiothérapie orale pendant 7 jours', description: 'Prise en charge proposée' })
  @IsOptional()
  @IsString()
  priseEnCharge?: string; // ✅ RENOMMÉ : planTraitement → priseEnCharge

  @ApiProperty({ required: false, example: 25 })
  @IsOptional()
  @IsNumber()
  tempsConsultation?: number;

  @ApiProperty({ required: false, type: ScoresCliniquesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoresCliniquesDto)
  scoresCliniques?: ScoresCliniquesDto;

  @ApiProperty({ required: false, enum: NiveauUrgence })
  @IsOptional()
  @IsEnum(NiveauUrgence)
  niveauUrgence?: NiveauUrgence;

  @ApiProperty({ required: false, enum: ConsultationOutcome })
  @IsOptional()
  @IsEnum(ConsultationOutcome)
  outcome?: ConsultationOutcome;

  // ❌ SUPPRIMÉ : examensSignificatifs

  @ApiProperty({ required: false, example: 'Surveillance clinique quotidienne' })
  @IsOptional()
  @IsString()
  suiviConsultation?: string;

  @ApiProperty({ required: false, type: [DiagnosisInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosisInputDto)
  diagnoses?: DiagnosisInputDto[];

  @ApiProperty({ required: false, type: [ComplaintInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComplaintInputDto)
  plaintes?: ComplaintInputDto[];
}
