import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsDate,
  IsBoolean,
  IsArray,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
} from '../../clinical-diagnosis/enums/clinical-diagnosis.enums';
import { ClinicalCriticalityLevel } from '../../clinical-context/enums/clinical-context.enums';

// ───────────────────────────────────────────
// SOAP — Section Subjectif
// ───────────────────────────────────────────
export class SubjectifDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeCas?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motifActuel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  plaintePrincipale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  symptomesRapportes?: string;
}

// ───────────────────────────────────────────
// SOAP — Section Objectif
// ───────────────────────────────────────────
export class ExamenPhysiqueDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teteEtCou?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thorax?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  abdomen?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  membresSuperieurs?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  membresInferieurs?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  neurologique?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  particularites?: string;
}

export class ObjectifDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  etatGeneral?: string;

  @ApiPropertyOptional({ description: 'Signes vitaux structurés (même format que consultation)' })
  @IsOptional()
  @IsObject()
  signesVitaux?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExamenPhysiqueDto)
  examenPhysique?: ExamenPhysiqueDto;
}

// ───────────────────────────────────────────
// SOAP — Section Appréciation
// ───────────────────────────────────────────
export class DiagnosticDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @ApiProperty({ enum: ['PRINCIPAL', 'ASSOCIE', 'COMPLICATION'] })
  @IsEnum(['PRINCIPAL', 'ASSOCIE', 'COMPLICATION'])
  type!: 'PRINCIPAL' | 'ASSOCIE' | 'COMPLICATION';

  /** Enrichissement optionnel : mapping vers le référentiel diagnostique. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  dictionaryId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cim10Code?: string;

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
}

export class AppreciationDto {
  @ApiPropertyOptional({ enum: ['FAVORABLE', 'STATIONNAIRE', 'DEFAVORABLE'] })
  @IsOptional()
  @IsEnum(['FAVORABLE', 'STATIONNAIRE', 'DEFAVORABLE'])
  evolution?: 'FAVORABLE' | 'STATIONNAIRE' | 'DEFAVORABLE';

  @ApiPropertyOptional({ type: [DiagnosticDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosticDto)
  diagnostics?: DiagnosticDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commentaireClinique?: string;
}

// ───────────────────────────────────────────
// SOAP — Section Programme
// ───────────────────────────────────────────
export class ProgrammeActionDto {
  @ApiProperty({ enum: ['EXAMEN_BIOLOGIQUE', 'IMAGERIE', 'ORDONNANCE', 'ACTE_INFIRMIER', 'INTERVENTION', 'SORTIE_PREVUE', 'TRANSFERT', 'AUTRE'] })
  @IsEnum(['EXAMEN_BIOLOGIQUE', 'IMAGERIE', 'ORDONNANCE', 'ACTE_INFIRMIER', 'INTERVENTION', 'SORTIE_PREVUE', 'TRANSFERT', 'AUTRE'])
  type!: 'EXAMEN_BIOLOGIQUE' | 'IMAGERIE' | 'ORDONNANCE' | 'ACTE_INFIRMIER' | 'INTERVENTION' | 'SORTIE_PREVUE' | 'TRANSFERT' | 'AUTRE';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  datePrevue?: string | null;

  @ApiProperty({ enum: ['PLANIFIE', 'EN_COURS', 'REALISE', 'ANNULE'], default: 'PLANIFIE' })
  @IsEnum(['PLANIFIE', 'EN_COURS', 'REALISE', 'ANNULE'])
  @IsOptional()
  statut?: 'PLANIFIE' | 'EN_COURS' | 'REALISE' | 'ANNULE';
}

export class ProgrammeDto {
  @ApiPropertyOptional({ type: [ProgrammeActionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProgrammeActionDto)
  actions?: ProgrammeActionDto[];
}

// ───────────────────────────────────────────
// SOAP complet
// ───────────────────────────────────────────
export class SoapDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SubjectifDto)
  subjectif?: SubjectifDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ObjectifDto)
  objectif?: ObjectifDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AppreciationDto)
  appreciation?: AppreciationDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ProgrammeDto)
  programme?: ProgrammeDto;
}

// ───────────────────────────────────────────
// CreateFollowUpDto — v6.0 SOAP
// ───────────────────────────────────────────
export class CreateFollowUpDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  hospitalizationId?: number;

  @ApiProperty({ type: Date })
  @Type(() => Date)
  @IsDate()
  @IsOptional()
  dateTime?: Date;

  // SECTION SOAP complète (remplace l'ancienne structure plate)
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SoapDto)
  soap?: SoapDto;

  // ── Legacy fields (conservés pour rétrocompatibilité, ignorés si soap est fourni) ──
  @ApiPropertyOptional({ description: 'DEPRECATED: utiliser soap.subjectif.resumeCas' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  alertDoctor?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  alertReason?: string;

  @ApiPropertyOptional({ description: 'Analyse IA générée côté backend' })
  @IsOptional()
  @IsObject()
  analyseIA?: any;
} 