import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsEnum, IsNumber, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export class HumeurDto {
  @ApiProperty({ required: false, enum: ['EUTHYMIQUE', 'DEPRESSIVE', 'EUPHORIQUE', 'IRRITABLE', 'ANXIEUSE'] })
  @IsOptional()
  @IsEnum(['EUTHYMIQUE', 'DEPRESSIVE', 'EUPHORIQUE', 'IRRITABLE', 'ANXIEUSE'])
  type?: 'EUTHYMIQUE' | 'DEPRESSIVE' | 'EUPHORIQUE' | 'IRRITABLE' | 'ANXIEUSE';

  @ApiProperty({ required: false, example: 'Humeur stable et adaptée' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Aucune variation' })
  @IsOptional()
  @IsString()
  variations?: string;
}

export class AffectDto {
  @ApiProperty({ required: false, enum: ['NORMAL', 'PLATE', 'INAPPROPRIEE', 'LABILE'] })
  @IsOptional()
  @IsEnum(['NORMAL', 'PLATE', 'INAPPROPRIEE', 'LABILE'])
  type?: 'NORMAL' | 'PLATE' | 'INAPPROPRIEE' | 'LABILE';

  @ApiProperty({ required: false, example: 'Affect congruent avec la situation' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class PenseeDto {
  @ApiProperty({ required: false, enum: ['NORMALE', 'RALENTIE', 'ACCELEREE', 'INCOHERENTE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'RALENTIE', 'ACCELEREE', 'INCOHERENTE'])
  vitesse?: 'NORMALE' | 'RALENTIE' | 'ACCELEREE' | 'INCOHERENTE';

  @ApiProperty({ required: false, enum: ['NORMALE', 'DISSOCIEE', 'PERSEEVERANTE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'DISSOCIEE', 'PERSEEVERANTE'])
  forme?: 'NORMALE' | 'DISSOCIEE' | 'PERSEEVERANTE';

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  ideesDelirantes?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  ideesObsessionnelles?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  ideesSuicidaires?: string;
}

export class PerceptionDto {
  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  hallucinations?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  illusions?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  derealisation?: string;
}

export class CognitionDto {
  @ApiProperty({ required: false, enum: ['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'])
  attention?: 'NORMALE' | 'LEGERE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, enum: ['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'])
  memoire?: 'NORMALE' | 'LEGERE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, enum: ['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'LEGERE', 'MODEREE', 'SEVERE'])
  orientation?: 'NORMALE' | 'LEGERE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, example: 'Aucun trouble' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class ComportementDto {
  @ApiProperty({ required: false, enum: ['NORMAL', 'AGITE', 'RETIRE', 'AGGRESSIF'] })
  @IsOptional()
  @IsEnum(['NORMAL', 'AGITE', 'RETIRE', 'AGGRESSIF'])
  type?: 'NORMAL' | 'AGITE' | 'RETIRE' | 'AGGRESSIF';

  @ApiProperty({ required: false, example: 'Comportement adapté' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Aucun' })
  @IsOptional()
  @IsString()
  tics?: string;

  @ApiProperty({ required: false, example: 'Aucun' })
  @IsOptional()
  @IsString()
  stereotypes?: string;
}

export class InsightDto {
  @ApiProperty({ required: false, enum: ['BON', 'PARTIEL', 'MAUVAIS', 'AUCUN'] })
  @IsOptional()
  @IsEnum(['BON', 'PARTIEL', 'MAUVAIS', 'AUCUN'])
  niveau?: 'BON' | 'PARTIEL' | 'MAUVAIS' | 'AUCUN';

  @ApiProperty({ required: false, example: 'Patient conscient de ses difficultés' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class ExamenPsychiatriqueDto {
  // ===== NOUVEAUX CHAMPS (FRONTEND) =====
  
  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  etatMental?: any; // EtatMentalDto à créer

  @ApiProperty({ required: false, type: PenseeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PenseeDto)
  pensee?: PenseeDto;

  @ApiProperty({ required: false, type: PerceptionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PerceptionDto)
  perception?: PerceptionDto;

  @ApiProperty({ required: false, type: CognitionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CognitionDto)
  cognition?: CognitionDto;

  @ApiProperty({ required: false, type: ComportementDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ComportementDto)
  comportement?: ComportementDto;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  evaluationRisque?: any; // EvaluationRisqueDto à créer

  @ApiProperty({ required: false, type: InsightDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => InsightDto)
  insight?: InsightDto;

  // ===== CHAMPS EXISTANTS (COMPATIBILITÉ) =====
  
  @ApiProperty({ required: false, type: HumeurDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HumeurDto)
  humeur?: HumeurDto;

  @ApiProperty({ required: false, type: AffectDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AffectDto)
  affect?: AffectDto;

  // ===== CHAMPS MISE À JOUR =====
  
  @ApiProperty({ required: false, example: 'Impression diagnostique psychiatrique' })
  @IsOptional()
  @IsString()
  diagnosticImpression?: string; // Changé de diagnostic à diagnosticImpression

  @ApiProperty({ required: false, example: ['Recommandation 1', 'Recommandation 2'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommandations?: string[];

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'ELEVEE'])
  urgence?: 'FAIBLE' | 'MODEREE' | 'ELEVEE';

  @ApiProperty({ required: false, example: 'Examen psychiatrique normal' })
  @IsOptional()
  @IsString()
  conclusion?: string; // Gardé pour compatibilité
}



