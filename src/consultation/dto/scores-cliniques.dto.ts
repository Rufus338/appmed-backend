import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsEnum, IsNumber, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

// ===== SCORES EXISTANTS (déjà dans l'entité) =====

export class ScoreCURB65Dto {
  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  confusion?: boolean;

  @ApiProperty({ required: false, example: 12 })
  @IsOptional()
  @IsNumber()
  uree?: number;

  @ApiProperty({ required: false, example: 22 })
  @IsOptional()
  @IsNumber()
  frequenceRespiratoire?: number;

  @ApiProperty({ required: false, example: 95 })
  @IsOptional()
  @IsNumber()
  tensionArterielleSystolique?: number;

  @ApiProperty({ required: false, example: 65 })
  @IsOptional()
  @IsNumber()
  age?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 0.1 })
  @IsOptional()
  @IsNumber()
  mortalite30Jours?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'ELEVEE'])
  gravite?: 'FAIBLE' | 'MODEREE' | 'ELEVEE';
}

export class ScoreCHADS2Dto {
  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  insuffisanceCardiaque?: boolean;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  hypertension?: boolean;

  @ApiProperty({ required: false, example: 75 })
  @IsOptional()
  @IsNumber()
  age?: number;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  diabete?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  accidentVasculaireCerebral?: boolean;

  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  risqueAVC?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, enum: ['NON', 'OUI', 'CONSIDERER'] })
  @IsOptional()
  @IsEnum(['NON', 'OUI', 'CONSIDERER'])
  recommandationAnticoagulation?: 'NON' | 'OUI' | 'CONSIDERER';
}

export class ScoreHASBLEDDto {
  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  hypertension?: boolean;

  @ApiProperty({ required: false, enum: ['NORMALE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'MODEREE', 'SEVERE'])
  fonctionRenale?: 'NORMALE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, enum: ['NORMALE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'MODEREE', 'SEVERE'])
  fonctionHepatique?: 'NORMALE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  accidentVasculaireCerebral?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  antecedentHemorragie?: boolean;

  @ApiProperty({ required: false, enum: ['STABLE', 'INSTABLE'] })
  @IsOptional()
  @IsEnum(['STABLE', 'INSTABLE'])
  INR?: 'STABLE' | 'INSTABLE';

  @ApiProperty({ required: false, example: 75 })
  @IsOptional()
  @IsNumber()
  age?: number;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  medicaments?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  alcool?: boolean;

  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  risqueHemorragie?: 'FAIBLE' | 'MODERE' | 'ELEVE';
}

// ===== NOUVEAUX SCORES ANESTHÉSIE ET RÉANIMATION =====

export class ScoreASADto {
  @ApiProperty({ required: false, enum: ['ASA1', 'ASA2', 'ASA3', 'ASA4', 'ASA5', 'ASA6'] })
  @IsOptional()
  @IsEnum(['ASA1', 'ASA2', 'ASA3', 'ASA4', 'ASA5', 'ASA6'])
  niveau?: 'ASA1' | 'ASA2' | 'ASA3' | 'ASA4' | 'ASA5' | 'ASA6';

  @ApiProperty({ required: false, example: 'Patient en bonne santé' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Risque anesthésique faible' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ScoreMallampatiDto {
  @ApiProperty({ required: false, enum: ['CLASSE1', 'CLASSE2', 'CLASSE3', 'CLASSE4'] })
  @IsOptional()
  @IsEnum(['CLASSE1', 'CLASSE2', 'CLASSE3', 'CLASSE4'])
  classe?: 'CLASSE1' | 'CLASSE2' | 'CLASSE3' | 'CLASSE4';

  @ApiProperty({ required: false, example: 'Voies aériennes facilement accessibles' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Intubation facile prévue' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ScoreCormackLehaneDto {
  @ApiProperty({ required: false, enum: ['GRADE1', 'GRADE2A', 'GRADE2B', 'GRADE3', 'GRADE4'] })
  @IsOptional()
  @IsEnum(['GRADE1', 'GRADE2A', 'GRADE2B', 'GRADE3', 'GRADE4'])
  grade?: 'GRADE1' | 'GRADE2A' | 'GRADE2B' | 'GRADE3' | 'GRADE4';

  @ApiProperty({ required: false, example: 'Cordes vocales complètement visibles' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Intubation facile' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ScoreAPACHEDto {
  @ApiProperty({ required: false, example: 15 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 0.25 })
  @IsOptional()
  @IsNumber()
  mortalitePredite?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  gravite?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, example: 'Score APACHE II standard' })
  @IsOptional()
  @IsString()
  version?: string;
}

export class ScoreSAPSDto {
  @ApiProperty({ required: false, example: 25 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 0.15 })
  @IsOptional()
  @IsNumber()
  mortalitePredite?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  gravite?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, example: 'Score SAPS II' })
  @IsOptional()
  @IsString()
  version?: string;
}

export class ScoreSOFADto {
  @ApiProperty({ required: false, example: 8 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  gravite?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, example: 'Dysfonction d\'organe modérée' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ScoreQSOFADto {
  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  sepsis?: boolean;

  @ApiProperty({ required: false, example: 'Risque de sepsis élevé' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ScoreGCSDto {
  @ApiProperty({ required: false, example: 15, minimum: 3, maximum: 15 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  ouvertureOculaire?: number;

  @ApiProperty({ required: false, example: 5, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsNumber()
  reponseVerbale?: number;

  @ApiProperty({ required: false, example: 6, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsNumber()
  reponseMotrice?: number;

  @ApiProperty({ required: false, enum: ['LEGER', 'MODERE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['LEGER', 'MODERE', 'SEVERE'])
  interpretation?: 'LEGER' | 'MODERE' | 'SEVERE';
}

export class ScoreRASSDto {
  @ApiProperty({ required: false, example: 0, minimum: -5, maximum: 4 })
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiProperty({ required: false, enum: ['COMAT', 'PROFOND', 'LEGER', 'AGITE', 'COMBATIF'] })
  @IsOptional()
  @IsEnum(['COMAT', 'PROFOND', 'LEGER', 'AGITE', 'COMBATIF'])
  niveau?: 'COMAT' | 'PROFOND' | 'LEGER' | 'AGITE' | 'COMBATIF';

  @ApiProperty({ required: false, example: 'Patient calme et coopératif' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class ScoreTISSDto {
  @ApiProperty({ required: false, example: 25 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 'Soins intensifs modérés' })
  @IsOptional()
  @IsString()
  interpretation?: string;

  @ApiProperty({ required: false, example: 'Charge de soins importante' })
  @IsOptional()
  @IsString()
  commentaire?: string;
}

export class ScoreCharlsonDto {
  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, example: 0.85 })
  @IsOptional()
  @IsNumber()
  survie10Ans?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  comorbidite?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, example: 'Diabète, HTA, insuffisance cardiaque' })
  @IsOptional()
  @IsString()
  pathologies?: string;
}

export class ScoreCPCDto {
  @ApiProperty({ required: false, enum: ['CPC1', 'CPC2', 'CPC3', 'CPC4', 'CPC5'] })
  @IsOptional()
  @IsEnum(['CPC1', 'CPC2', 'CPC3', 'CPC4', 'CPC5'])
  niveau?: 'CPC1' | 'CPC2' | 'CPC3' | 'CPC4' | 'CPC5';

  @ApiProperty({ required: false, example: 'Bonne récupération cérébrale' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false, example: 'Pronostic favorable' })
  @IsOptional()
  @IsString()
  interpretation?: string;
}

// ===== SCORES D'URGENCE ET GRAVITÉ (de l'entité) =====

export class ScoreGlasgowDto {
  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  ouvertureOculaire?: number;

  @ApiProperty({ required: false, example: 5, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsNumber()
  reponseVerbale?: number;

  @ApiProperty({ required: false, example: 6, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsNumber()
  reponseMotrice?: number;

  @ApiProperty({ required: false, example: 15, minimum: 3, maximum: 15 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['COMA_PROFOND', 'COMA_MODERE', 'SEDATION', 'NORMAL'] })
  @IsOptional()
  @IsEnum(['COMA_PROFOND', 'COMA_MODERE', 'SEDATION', 'NORMAL'])
  interpretation?: 'COMA_PROFOND' | 'COMA_MODERE' | 'SEDATION' | 'NORMAL';
}

export class ScoreWellsDto {
  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  cancer?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  paralysie?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  immobilisation?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  douleurThoracique?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  hemoptysie?: boolean;

  @ApiProperty({ required: false, example: 95 })
  @IsOptional()
  @IsNumber()
  frequenceCardiaque?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  signesDVT?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  antecedentsDVT?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  chirurgieRecente?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  diagnosticAlternatif?: boolean;

  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'ELEVEE'])
  probabiliteEP?: 'FAIBLE' | 'ELEVEE';
}

// ===== SCORES DE RISQUE GÉNÉRAUX (de l'entité) =====

export class ScoreBradenDto {
  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  perceptionSensitive?: number;

  @ApiProperty({ required: false, example: 3, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  humidite?: number;

  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  activite?: number;

  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  mobilite?: number;

  @ApiProperty({ required: false, example: 4, minimum: 1, maximum: 4 })
  @IsOptional()
  @IsNumber()
  nutrition?: number;

  @ApiProperty({ required: false, example: 3, minimum: 1, maximum: 3 })
  @IsOptional()
  @IsNumber()
  frictionCisaillement?: number;

  @ApiProperty({ required: false, example: 22 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE', 'TRES_ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE', 'TRES_ELEVE'])
  risqueEscarres?: 'FAIBLE' | 'MODERE' | 'ELEVE' | 'TRES_ELEVE';
}

export class ScoreMorseDto {
  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  antecedentsChute?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  diagnosticSecondaire?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  aideMarche?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  perfusionIV?: boolean;

  @ApiProperty({ required: false, enum: ['NORMALE', 'FAIBLE', 'IMPAIREE'] })
  @IsOptional()
  @IsEnum(['NORMALE', 'FAIBLE', 'IMPAIREE'])
  deambulation?: 'NORMALE' | 'FAIBLE' | 'IMPAIREE';

  @ApiProperty({ required: false, enum: ['ORIENTE', 'DESORIENTE'] })
  @IsOptional()
  @IsEnum(['ORIENTE', 'DESORIENTE'])
  etatMental?: 'ORIENTE' | 'DESORIENTE';

  @ApiProperty({ required: false, example: 25 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  risqueChute?: 'FAIBLE' | 'MODERE' | 'ELEVE';
}

// ===== SCORES COGNITIFS ET PSYCHIATRIQUES (de l'entité) =====

export class ScoreConfusionDto {
  @ApiProperty({ required: false, enum: ['CAM', '4AT', 'MMSE'] })
  @IsOptional()
  @IsEnum(['CAM', '4AT', 'MMSE'])
  type?: 'CAM' | '4AT' | 'MMSE';

  @ApiProperty({ required: false, example: {} })
  @IsOptional()
  criteres?: any;

  @ApiProperty({ required: false, example: 8 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['NORMAL', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMAL', 'LEGERE', 'MODEREE', 'SEVERE'])
  interpretation?: 'NORMAL' | 'LEGERE' | 'MODEREE' | 'SEVERE';
}

export class ScoreDepressionDto {
  @ApiProperty({ required: false, enum: ['PHQ9', 'GDS', 'HADS'] })
  @IsOptional()
  @IsEnum(['PHQ9', 'GDS', 'HADS'])
  type?: 'PHQ9' | 'GDS' | 'HADS';

  @ApiProperty({ required: false, example: {} })
  @IsOptional()
  criteres?: any;

  @ApiProperty({ required: false, example: 12 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['AUCUNE', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['AUCUNE', 'LEGERE', 'MODEREE', 'SEVERE'])
  interpretation?: 'AUCUNE' | 'LEGERE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, example: ['Suivi psychiatrique', 'Antidépresseurs'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommandations?: string[];
}

export class ScoreAnxieteDto {
  @ApiProperty({ required: false, enum: ['GAD7', 'HADS', 'STAI'] })
  @IsOptional()
  @IsEnum(['GAD7', 'HADS', 'STAI'])
  type?: 'GAD7' | 'HADS' | 'STAI';

  @ApiProperty({ required: false, example: {} })
  @IsOptional()
  criteres?: any;

  @ApiProperty({ required: false, example: 10 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['AUCUNE', 'LEGERE', 'MODEREE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['AUCUNE', 'LEGERE', 'MODEREE', 'SEVERE'])
  interpretation?: 'AUCUNE' | 'LEGERE' | 'MODEREE' | 'SEVERE';

  @ApiProperty({ required: false, example: ['Thérapie cognitive', 'Anxiolytiques'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommandations?: string[];
}

// ===== SCORES OBSTÉTRICAUX ET PÉDIATRIQUES (de l'entité) =====

export class EvaluationAPGARDto {
  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  apparence?: number;

  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  pouls?: number;

  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  grimace?: number;

  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  activite?: number;

  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  respiration?: number;

  @ApiProperty({ required: false, example: 10 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['EXCELLENT', 'BON', 'FAIBLE', 'CRITIQUE'] })
  @IsOptional()
  @IsEnum(['EXCELLENT', 'BON', 'FAIBLE', 'CRITIQUE'])
  evaluation?: 'EXCELLENT' | 'BON' | 'FAIBLE' | 'CRITIQUE';
}

export class ScoreAPGARDto {
  @ApiProperty({ required: false, type: EvaluationAPGARDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => EvaluationAPGARDto)
  minute1?: EvaluationAPGARDto;

  @ApiProperty({ required: false, type: EvaluationAPGARDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => EvaluationAPGARDto)
  minute5?: EvaluationAPGARDto;

  @ApiProperty({ required: false, type: EvaluationAPGARDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => EvaluationAPGARDto)
  minute10?: EvaluationAPGARDto;

  @ApiProperty({ required: false, enum: ['NORMAL', 'MODERE', 'SEVERE'] })
  @IsOptional()
  @IsEnum(['NORMAL', 'MODERE', 'SEVERE'])
  interpretation?: 'NORMAL' | 'MODERE' | 'SEVERE';

  @ApiProperty({ required: false, example: 'Surveillance renforcée recommandée' })
  @IsOptional()
  @IsString()
  actionRecommandee?: string;
}

export class ScoreBaumegartenDto {
  @ApiProperty({ required: false, example: 65 })
  @IsOptional()
  @IsNumber()
  age?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreAge?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  antecedentsCardio?: boolean;

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreAntecedents?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  douleurThoracique?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  dyspnee?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  syncope?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  palpitations?: boolean;

  @ApiProperty({ required: false, example: 0 })
  @IsOptional()
  @IsNumber()
  scoreSignes?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  tabac?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  diabete?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  hypertension?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  dyslipidemie?: boolean;

  @ApiProperty({ required: false, example: 0 })
  @IsOptional()
  @IsNumber()
  scoreFacteurs?: number;

  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  interpretation?: 'FAIBLE' | 'MODERE' | 'ELEVE';

  @ApiProperty({ required: false, enum: ['FAIBLE', 'INTERMEDIAIRE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'INTERMEDIAIRE', 'ELEVE'])
  risqueCardiovasculaire?: 'FAIBLE' | 'INTERMEDIAIRE' | 'ELEVE';

  @ApiProperty({ required: false, example: ['Électrocardiogramme', 'Échographie cardiaque'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommandations?: string[];
}

export class ScoreBishopDto {
  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 3 })
  @IsOptional()
  @IsNumber()
  dilatation?: number;

  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 3 })
  @IsOptional()
  @IsNumber()
  effacement?: number;

  @ApiProperty({ required: false, example: 1, minimum: 0, maximum: 3 })
  @IsOptional()
  @IsNumber()
  station?: number;

  @ApiProperty({ required: false, example: 1, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  consistance?: number;

  @ApiProperty({ required: false, example: 1, minimum: 0, maximum: 2 })
  @IsOptional()
  @IsNumber()
  position?: number;

  @ApiProperty({ required: false, example: 7 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['DEFAVORABLE', 'INTERMEDIAIRE', 'FAVORABLE'] })
  @IsOptional()
  @IsEnum(['DEFAVORABLE', 'INTERMEDIAIRE', 'FAVORABLE'])
  interpretation?: 'DEFAVORABLE' | 'INTERMEDIAIRE' | 'FAVORABLE';

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'ELEVEE'])
  probabiliteAccouchement?: 'FAIBLE' | 'MODEREE' | 'ELEVEE';
}

export class ScoreFisherDto {
  @ApiProperty({ required: false, example: 35 })
  @IsOptional()
  @IsNumber()
  age?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreAge?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  antecedentsCesarienne?: boolean;

  @ApiProperty({ required: false, example: 0 })
  @IsOptional()
  @IsNumber()
  scoreAntecedents?: number;

  @ApiProperty({ required: false, enum: ['CEPHALIQUE', 'SIEGE', 'TRANSVERSE'] })
  @IsOptional()
  @IsEnum(['CEPHALIQUE', 'SIEGE', 'TRANSVERSE'])
  presentation?: 'CEPHALIQUE' | 'SIEGE' | 'TRANSVERSE';

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scorePresentation?: number;

  @ApiProperty({ required: false, example: 3200 })
  @IsOptional()
  @IsNumber()
  poidsFetal?: number;

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scorePoids?: number;

  @ApiProperty({ required: false, enum: ['ELECTIVE', 'URGENTE', 'EMERGENCE'] })
  @IsOptional()
  @IsEnum(['ELECTIVE', 'URGENTE', 'EMERGENCE'])
  urgence?: 'ELECTIVE' | 'URGENTE' | 'EMERGENCE';

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreUrgence?: number;

  @ApiProperty({ required: false, example: 6 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE'])
  risqueCesarienne?: 'FAIBLE' | 'MODERE' | 'ELEVE';
}

// ===== SCORES GYNÉCOLOGIQUES (de l'entité) =====

export class ScoreRisqueObstetricalDto {
  @ApiProperty({ required: false, example: 28 })
  @IsOptional()
  @IsNumber()
  ageMere?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  grossessesMultiples?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  diabeteGestationnel?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  hypertension?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  preeclampsie?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  placentaPrevia?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  rupturePrematuree?: boolean;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODERE', 'ELEVE', 'TRES_ELEVE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODERE', 'ELEVE', 'TRES_ELEVE'])
  niveauRisque?: 'FAIBLE' | 'MODERE' | 'ELEVE' | 'TRES_ELEVE';

  @ApiProperty({ required: false, example: ['Surveillance tensionnelle', 'Contrôle glycémique'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  surveillanceRecommandee?: string[];
}

export class ScoreDouleurPelvienneDto {
  @ApiProperty({ required: false, example: 2, minimum: 0, maximum: 3 })
  @IsOptional()
  @IsNumber()
  intensite?: number;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  hypogastre?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  fosseIliagueDroite?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  fosseIliagueGauche?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  regionLombaire?: boolean;

  @ApiProperty({ required: false, enum: ['CRAMPES', 'POINTE', 'DIFFUSE', 'RADIANTE'] })
  @IsOptional()
  @IsEnum(['CRAMPES', 'POINTE', 'DIFFUSE', 'RADIANTE'])
  type?: 'CRAMPES' | 'POINTE' | 'DIFFUSE' | 'RADIANTE';

  @ApiProperty({ required: false, enum: ['CONTINUE', 'INTERMITTENT', 'CYCLIQUE'] })
  @IsOptional()
  @IsEnum(['CONTINUE', 'INTERMITTENT', 'CYCLIQUE'])
  rythme?: 'CONTINUE' | 'INTERMITTENT' | 'CYCLIQUE';

  @ApiProperty({ required: false, example: ['Stress', 'Exercice'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  facteursDeclencheurs?: string[];

  @ApiProperty({ required: false, example: 6 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'ELEVEE'])
  urgence?: 'FAIBLE' | 'MODEREE' | 'ELEVEE';
}

export class ScoreSaignementDto {
  @ApiProperty({ required: false, enum: ['LEGER', 'MODERE', 'ABONDANT', 'HEMORRAGIQUE'] })
  @IsOptional()
  @IsEnum(['LEGER', 'MODERE', 'ABONDANT', 'HEMORRAGIQUE'])
  abondance?: 'LEGER' | 'MODERE' | 'ABONDANT' | 'HEMORRAGIQUE';

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreAbondance?: number;

  @ApiProperty({ required: false, enum: ['ROUGE_VIF', 'ROUGE_FONCE', 'MARON', 'NOIR'] })
  @IsOptional()
  @IsEnum(['ROUGE_VIF', 'ROUGE_FONCE', 'MARON', 'NOIR'])
  couleur?: 'ROUGE_VIF' | 'ROUGE_FONCE' | 'MARON' | 'NOIR';

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreCouleur?: number;

  @ApiProperty({ required: false, example: 48 })
  @IsOptional()
  @IsNumber()
  duree?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreDuree?: number;

  @ApiProperty({ required: false, enum: ['MENSTRUEL', 'INTERMENSTRUEL', 'POST_COIT', 'POST_MENOPAUSE'] })
  @IsOptional()
  @IsEnum(['MENSTRUEL', 'INTERMENSTRUEL', 'POST_COIT', 'POST_MENOPAUSE'])
  contexte?: 'MENSTRUEL' | 'INTERMENSTRUEL' | 'POST_COIT' | 'POST_MENOPAUSE';

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreContexte?: number;

  @ApiProperty({ required: false, example: 5 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'ELEVEE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'ELEVEE'])
  urgence?: 'FAIBLE' | 'MODEREE' | 'ELEVEE';

  @ApiProperty({ required: false, example: ['Échographie pelvienne', 'Bilan hormonal'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  actionRecommandee?: string[];
}

export class ScoreContractionsDto {
  @ApiProperty({ required: false, example: 3 })
  @IsOptional()
  @IsNumber()
  frequence?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreFrequence?: number;

  @ApiProperty({ required: false, example: 45 })
  @IsOptional()
  @IsNumber()
  duree?: number;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreDuree?: number;

  @ApiProperty({ required: false, enum: ['FAIBLE', 'MODEREE', 'FORTE'] })
  @IsOptional()
  @IsEnum(['FAIBLE', 'MODEREE', 'FORTE'])
  intensite?: 'FAIBLE' | 'MODEREE' | 'FORTE';

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  scoreIntensite?: number;

  @ApiProperty({ required: false, enum: ['IRREGULIERES', 'REGULIERES'] })
  @IsOptional()
  @IsEnum(['IRREGULIERES', 'REGULIERES'])
  regularite?: 'IRREGULIERES' | 'REGULIERES';

  @ApiProperty({ required: false, example: 1 })
  @IsOptional()
  @IsNumber()
  scoreRegularite?: number;

  @ApiProperty({ required: false, example: 7 })
  @IsOptional()
  @IsNumber()
  scoreTotal?: number;

  @ApiProperty({ required: false, enum: ['LATENTE', 'ACTIVE', 'TRANSITION', 'EXPULSIVE'] })
  @IsOptional()
  @IsEnum(['LATENTE', 'ACTIVE', 'TRANSITION', 'EXPULSIVE'])
  phaseTravail?: 'LATENTE' | 'ACTIVE' | 'TRANSITION' | 'EXPULSIVE';

  @ApiProperty({ required: false, example: ['Surveillance cardiotocographique', 'Préparation accouchement'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommandations?: string[];
}

// ===== DTO PRINCIPAL DES SCORES CLINIQUES =====

export class ScoresCliniquesDto {
  // Scores existants
  @ApiProperty({ required: false, type: ScoreCURB65Dto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreCURB65Dto)
  curb65?: ScoreCURB65Dto;

  @ApiProperty({ required: false, type: ScoreCHADS2Dto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreCHADS2Dto)
  chads2?: ScoreCHADS2Dto;

  @ApiProperty({ required: false, type: ScoreHASBLEDDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreHASBLEDDto)
  hasbled?: ScoreHASBLEDDto;

  // Nouveaux scores anesthésie
  @ApiProperty({ required: false, type: ScoreASADto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreASADto)
  asa?: ScoreASADto;

  @ApiProperty({ required: false, type: ScoreMallampatiDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreMallampatiDto)
  mallampati?: ScoreMallampatiDto;

  // Nouveaux scores bloc opératoire
  @ApiProperty({ required: false, type: ScoreCormackLehaneDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreCormackLehaneDto)
  cormackLehane?: ScoreCormackLehaneDto;

  // Nouveaux scores réanimation
  @ApiProperty({ required: false, type: ScoreAPACHEDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreAPACHEDto)
  apache?: ScoreAPACHEDto;

  @ApiProperty({ required: false, type: ScoreSAPSDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreSAPSDto)
  saps?: ScoreSAPSDto;

  @ApiProperty({ required: false, type: ScoreSOFADto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreSOFADto)
  sofa?: ScoreSOFADto;

  @ApiProperty({ required: false, type: ScoreQSOFADto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreQSOFADto)
  qsofa?: ScoreQSOFADto;

  @ApiProperty({ required: false, type: ScoreGCSDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreGCSDto)
  gcs?: ScoreGCSDto;

  @ApiProperty({ required: false, type: ScoreRASSDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreRASSDto)
  rass?: ScoreRASSDto;

  @ApiProperty({ required: false, type: ScoreTISSDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreTISSDto)
  tiss?: ScoreTISSDto;

  // Nouveaux scores pronostic long terme
  @ApiProperty({ required: false, type: ScoreCharlsonDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreCharlsonDto)
  charlson?: ScoreCharlsonDto;

  @ApiProperty({ required: false, type: ScoreCPCDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreCPCDto)
  cpc?: ScoreCPCDto;

  // ===== NOUVEAUX SCORES MANQUANTS (FRONTEND) =====
  
  @ApiProperty({ required: false, type: ScoreGlasgowDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreGlasgowDto)
  glasgow?: ScoreGlasgowDto;

  @ApiProperty({ required: false, type: ScoreWellsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreWellsDto)
  wells?: ScoreWellsDto;

  @ApiProperty({ required: false, type: ScoreBradenDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreBradenDto)
  braden?: ScoreBradenDto;

  @ApiProperty({ required: false, type: ScoreMorseDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreMorseDto)
  morse?: ScoreMorseDto;

  @ApiProperty({ required: false, type: ScoreConfusionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreConfusionDto)
  confusion?: ScoreConfusionDto;

  @ApiProperty({ required: false, type: ScoreDepressionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreDepressionDto)
  depression?: ScoreDepressionDto;

  @ApiProperty({ required: false, type: ScoreAnxieteDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreAnxieteDto)
  anxiete?: ScoreAnxieteDto;

  @ApiProperty({ required: false, type: ScoreAPGARDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreAPGARDto)
  apgar?: ScoreAPGARDto;

  @ApiProperty({ required: false, type: ScoreBaumegartenDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreBaumegartenDto)
  baumegarten?: ScoreBaumegartenDto;

  @ApiProperty({ required: false, type: ScoreBishopDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreBishopDto)
  bishop?: ScoreBishopDto;

  @ApiProperty({ required: false, type: ScoreFisherDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoreFisherDto)
  fisher?: ScoreFisherDto;

  @ApiProperty({ required: false, example: 'Scores cliniques complets' })
  @IsOptional()
  @IsString()
  commentaire?: string;
}

