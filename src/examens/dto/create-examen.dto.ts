import {
  IsString,
  IsIn,
  IsOptional,
  IsInt,
  ValidateNested,
  IsArray,
  IsObject,
  IsNumber,
  IsBoolean,
  IsEnum,
  IsDateString,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { 
  ExamenType, 
  ExamenNature,
  ExamenStatus, 
  ExamenPriorite, 
  ResultatStructure, 
  InterpretationIA,
  FichierResultat
} from '../examens.entity';

/**
 * DTOs pour les résultats structurés simplifiés
 */
export class ParametreLaboDto {
  @ApiProperty({ description: 'Nom du paramètre' })
  @IsString()
  nom!: string;

  @ApiProperty({ description: 'Valeur mesurée' })
  valeur!: string | number;

  @ApiProperty({ description: 'Unité de mesure', required: false })
  @IsOptional()
  @IsString()
  unite?: string;

  @ApiProperty({ description: 'Valeur normale de référence' })
  @IsString()
  valeurNormale!: string;

  @ApiProperty({ 
    description: 'Statut du paramètre',
    enum: ['NORMAL', 'ELEVE', 'DIMINUE', 'CRITIQUE']
  })
  @IsEnum(['NORMAL', 'ELEVE', 'DIMINUE', 'CRITIQUE'])
  statut!: 'NORMAL' | 'ELEVE' | 'DIMINUE' | 'CRITIQUE';
}

export class ResultatLaboDto {
  @ApiProperty({ type: [ParametreLaboDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParametreLaboDto)
  parametres!: ParametreLaboDto[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  resume?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  methodeAnalyse?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  laboratoire?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  datePrelevement?: Date;
}

/**
 * DTO pour les fichiers de résultats
 */
export class FichierResultatDto {
  @ApiProperty({ description: 'Nom du fichier' })
  @IsString()
  nom!: string;

  @ApiProperty({ description: 'Chemin du fichier' })
  @IsString()
  chemin!: string;

  @ApiProperty({ 
    description: 'Type de fichier',
    enum: ['PDF', 'IMAGE', 'DOCUMENT']
  })
  @IsEnum(['PDF', 'IMAGE', 'DOCUMENT'])
  type!: 'PDF' | 'IMAGE' | 'DOCUMENT';

  @ApiProperty({ description: 'Taille du fichier en bytes' })
  @IsNumber()
  taille!: number;

  @ApiProperty({ description: 'Date d\'upload' })
  @IsDateString()
  dateUpload!: Date;

  @ApiProperty({ description: 'Description optionnelle', required: false })
  @IsOptional()
  @IsString()
  description?: string;
}

/**
 * DTO pour l'interprétation IA simplifiée
 */
export class EvaluationCliniqueDto {
  @ApiProperty({ enum: ['NORMAL', 'ANORMAL', 'CRITIQUE'] })
  @IsEnum(['NORMAL', 'ANORMAL', 'CRITIQUE'])
  normalite!: 'NORMAL' | 'ANORMAL' | 'CRITIQUE';

  @ApiProperty({ enum: ['BASSE', 'MOYENNE', 'HAUTE', 'CRITIQUE'] })
  @IsEnum(['BASSE', 'MOYENNE', 'HAUTE', 'CRITIQUE'])
  urgence!: 'BASSE' | 'MOYENNE' | 'HAUTE' | 'CRITIQUE';
}

export class DiagnosticSuggereDto {
  @ApiProperty()
  @IsString()
  diagnostic!: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  probabilite!: number;
}

export class InterpretationIADto {
  @ApiProperty()
  @IsString()
  resume!: string;

  @ApiProperty({ type: EvaluationCliniqueDto })
  @ValidateNested()
  @Type(() => EvaluationCliniqueDto)
  evaluation!: EvaluationCliniqueDto;

  @ApiProperty({ type: [DiagnosticSuggereDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosticSuggereDto)
  diagnosticsSuggeres?: DiagnosticSuggereDto[];
}

export class CreateExamenDto {
  // ========================================
  // SECTION ASSOCIATIONS
  // ========================================

  @ApiProperty({ 
    example: 5, 
    description: 'ID de la consultation concernee (optionnel si prescription libre)',
    required: false 
  })
  @IsOptional()
  @ValidateIf(o => !o.hospitalisationId)
  @Type(() => Number)
  @IsInt()
  consultationId?: number;

  @ApiProperty({ 
    example: 3, 
    description: 'ID de l\'hospitalisation concernee (optionnel si prescription libre)',
    required: false 
  })
  @IsOptional()
  @ValidateIf(o => !o.consultationId)
  @Type(() => Number)
  @IsInt()
  hospitalisationId?: number;
  @ApiProperty({ example: 42, description: 'ID du suivi d\'hospitalisation (optionnel)', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  hospitalizationFollowUpId?: number;
  @ApiProperty({ example: 3, description: 'ID du patient', required: false })
  @IsOptional()
  @ValidateIf(o => !o.nomClient)
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  /** Client externe : nom pour les patients sans dossier (prescription externe) */
  @ApiProperty({ example: 'Jean Dupont', description: 'Nom du client externe (si pas de patient enregistré)', required: false })
  @IsOptional()
  @ValidateIf(o => !o.patientId)
  @IsString()
  nomClient?: string;

  /** Téléphone du client externe */
  @ApiProperty({ example: '+243 812 345 678', required: false })
  @IsOptional()
  @IsString()
  telephoneClient?: string;

  /** Prescription provenant d'un médecin extérieur */
  @ApiProperty({ default: false, required: false })
  @IsOptional()
  @IsBoolean()
  estPrescriptionExterne?: boolean;

  /** Source de la prescription externe */
  @ApiProperty({ example: 'Hôpital Central', required: false })
  @IsOptional()
  @IsString()
  sourceExterne?: string;

  @ApiProperty({ example: 'uuid-here', description: 'ID du membership du médecin prescripteur (UUID)', required: false })
  @IsOptional()
  @IsString()
  prescripteurMembershipId?: string;

  @ApiProperty({ example: 'uuid-here', description: 'ID du membership du technicien/biologiste (UUID)', required: false })
  @IsOptional()
  @IsString()
  technicienMembershipId?: string;

  // ========================================
  // SECTION DEMANDE
  // ========================================

  @ApiProperty({
    example: ExamenType.BIOLOGIE,
    enum: ExamenType,
    description: 'Type d\'examen simplifié',
  })
  @IsIn(Object.values(ExamenType))
  type!: ExamenType;

  @ApiProperty({
    example: ExamenNature.CRP,
    enum: ExamenNature,
    description: 'Nature de l\'examen simplifiée',
  })
  @IsIn(Object.values(ExamenNature))
  nature!: ExamenNature;

  @ApiProperty({ example: 'Analyse sanguine de routine', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ 
    enum: ExamenStatus, 
    default: ExamenStatus.DEMANDE,
    required: false 
  })
  @IsOptional()
  @IsIn(Object.values(ExamenStatus))
  status?: ExamenStatus;

  @ApiProperty({ 
    enum: ExamenPriorite, 
    default: ExamenPriorite.NORMALE,
    required: false 
  })
  @IsOptional()
  @IsIn(Object.values(ExamenPriorite))
  priorite?: ExamenPriorite;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  datePrevue?: Date;

  @ApiProperty({ example: 'Patient à jeun depuis 12h', required: false })
  @IsOptional()
  @IsString()
  instructions?: string;

  // ========================================
  // SECTION FACTURATION
  // ========================================
  @ApiProperty({ example: 15000, description: 'Prix de l\'examen en FC', required: false })
  @IsOptional()
  @IsNumber()
  prix?: number;

  @ApiProperty({ example: 'NFS', description: 'Code unique de l\'examen', required: false })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: '2h', description: 'Délai estimé pour le résultat', required: false })
  @IsOptional()
  @IsString()
  delaiEstime?: string;

  // ========================================
  // SECTION RÉSULTATS
  // ========================================

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  dateRealisation?: Date;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  dateReceptionResultats?: Date;

  @ApiProperty({
    required: false,
    description: 'Résultats structurés simplifiés',
    type: ResultatLaboDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ResultatLaboDto)
  resultatsStructures?: ResultatLaboDto;

  @ApiProperty({ example: 'Résultat: CRP à 25mg/L', required: false })
  @IsOptional()
  @IsString()
  resultats?: string;

  @ApiProperty({
    required: false,
    description: 'Fichiers de résultats (PDF, images)',
    type: [FichierResultatDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FichierResultatDto)
  fichiersResultats?: FichierResultatDto[];

  // ========================================
  // SECTION VALIDATION MÉDICALE
  // ========================================

  @ApiProperty({
    required: false,
    description: 'Diagnostics confirmés',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, description: 'Prise en charge' })
  @IsOptional()
  @IsString()
  priseEnCharge?: string;

  // ========================================
  // SECTION INTERPRÉTATION IA
  // ========================================

  @ApiProperty({
    required: false,
    description: 'Interprétation IA simplifiée',
    type: InterpretationIADto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => InterpretationIADto)
  interpretationIA?: InterpretationIADto;

  // ========================================
  // SECTION OBSERVATIONS INFIRMIÈRES
  // ========================================

  @ApiProperty({ required: false, description: 'Notes infirmières' })
  @IsOptional()
  @IsString()
  notesInfirmieres?: string;
}
