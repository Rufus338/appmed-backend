import { ApiProperty } from '@nestjs/swagger';
import {
  IsOptional,
  IsNumber,
  IsEnum,
  IsBoolean,
  IsString,
  ValidateNested,
  IsObject,
  Min,
  Max,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  Validate,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Create Patient Vitals DTO
 * Used when nurse enters vital signs in waiting queue
 * Single endpoint for post-triage vitals updates
 */

export class TensionArterielleVitalsDto {
  @ApiProperty({ required: false, example: 140, minimum: 50, maximum: 250 })
  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(250)
  systolique?: number;

  @ApiProperty({ required: false, example: 90, minimum: 30, maximum: 150 })
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(150)
  diastolique?: number;

  @ApiProperty({ required: false, enum: ['COUCHE', 'ASSIS', 'DEBOUT'] })
  @IsOptional()
  @IsEnum(['COUCHE', 'ASSIS', 'DEBOUT'])
  position?: 'COUCHE' | 'ASSIS' | 'DEBOUT';

  @ApiProperty({ required: false, enum: ['GAUCHE', 'DROIT'] })
  @IsOptional()
  @IsEnum(['GAUCHE', 'DROIT'])
  bras?: 'GAUCHE' | 'DROIT';
}

export class FrequenceCardiaqueVitalsDto {
  @ApiProperty({ required: false, example: 80, minimum: 30, maximum: 300 })
  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(300)
  valeur?: number;

  @ApiProperty({ required: false, enum: ['REGULIER', 'IRREGULIER'] })
  @IsOptional()
  @IsEnum(['REGULIER', 'IRREGULIER'])
  rythme?: 'REGULIER' | 'IRREGULIER';
}

export class FrequenceRespiratoireVitalsDto {
  @ApiProperty({ required: false, example: 16, minimum: 6, maximum: 60 })
  @IsOptional()
  @IsNumber()
  @Min(6)
  @Max(60)
  valeur?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  difficulte?: boolean;
}

export class TemperatureVitalsDto {
  @ApiProperty({ required: false, example: 37.2, minimum: 34, maximum: 43 })
  @IsOptional()
  @IsNumber()
  @Min(34)
  @Max(43)
  valeur?: number;

  @ApiProperty({
    required: false,
    enum: ['RECTALE', 'BUCCALE', 'AXILLAIRE', 'AURICULAIRE', 'FRONTALE'],
  })
  @IsOptional()
  @IsEnum(['RECTALE', 'BUCCALE', 'AXILLAIRE', 'AURICULAIRE', 'FRONTALE'])
  voie?: 'RECTALE' | 'BUCCALE' | 'AXILLAIRE' | 'AURICULAIRE' | 'FRONTALE';
}

export class SaturationOxygeneVitalsDto {
  @ApiProperty({ required: false, example: 98, minimum: 50, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(100)
  valeur?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  sousOxygene?: boolean;

  @ApiProperty({ required: false, example: 2, minimum: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  debitOxygene?: number;
}

export class GlycemieVitalsDto {
  @ApiProperty({ required: false, example: 120, minimum: 20, maximum: 600 })
  @IsOptional()
  @IsNumber()
  @Min(20)
  @Max(600)
  valeur?: number;

  @ApiProperty({
    required: false,
    enum: ['A_JEUN', 'POST_PRANDIAL', 'ALEATOIRE'],
  })
  @IsOptional()
  @IsEnum(['A_JEUN', 'POST_PRANDIAL', 'ALEATOIRE'])
  momentMesure?: 'A_JEUN' | 'POST_PRANDIAL' | 'ALEATOIRE';
}

export class AnthropometrieVitalsDto {
  @ApiProperty({ required: false, example: 75, minimum: 20, maximum: 300 })
  @IsOptional()
  @IsNumber()
  @Min(20)
  @Max(300)
  poids?: number;

  @ApiProperty({ required: false, example: 175, minimum: 50, maximum: 250 })
  @IsOptional()
  @IsNumber()
  @Min(50)
  @Max(250)
  taille?: number;

  @ApiProperty({
    required: false,
    example: 24.5,
    minimum: 10,
    maximum: 60,
    description: 'IMC auto-calculé si poids et taille fournis',
  })
  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(60)
  imc?: number;
}

export class DouleurVitalsDto {
  @ApiProperty({
    required: false,
    example: 3,
    minimum: 0,
    maximum: 10,
    description: 'Échelle de douleur 0-10',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  score?: number;

  @ApiProperty({ required: false, example: 'Abdomen' })
  @IsOptional()
  @IsString()
  localisation?: string;
}

/**
 * Main DTO for creating/updating patient vitals
 */
export class CreatePatientVitalsDto {
  @ApiProperty({
    required: false,
    type: TensionArterielleVitalsDto,
    description: 'Tension artérielle',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TensionArterielleVitalsDto)
  tensionArterielle?: TensionArterielleVitalsDto;

  @ApiProperty({
    required: false,
    type: FrequenceCardiaqueVitalsDto,
    description: 'Fréquence cardiaque',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => FrequenceCardiaqueVitalsDto)
  frequenceCardiaque?: FrequenceCardiaqueVitalsDto;

  @ApiProperty({
    required: false,
    type: FrequenceRespiratoireVitalsDto,
    description: 'Fréquence respiratoire',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => FrequenceRespiratoireVitalsDto)
  frequenceRespiratoire?: FrequenceRespiratoireVitalsDto;

  @ApiProperty({
    required: false,
    type: TemperatureVitalsDto,
    description: 'Température',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TemperatureVitalsDto)
  temperature?: TemperatureVitalsDto;

  @ApiProperty({
    required: false,
    type: SaturationOxygeneVitalsDto,
    description: 'Saturation en oxygène',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SaturationOxygeneVitalsDto)
  saturationOxygene?: SaturationOxygeneVitalsDto;

  @ApiProperty({
    required: false,
    type: GlycemieVitalsDto,
    description: 'Glycémie',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GlycemieVitalsDto)
  glycemie?: GlycemieVitalsDto;

  @ApiProperty({
    required: false,
    type: AnthropometrieVitalsDto,
    description: 'Poids, taille, IMC',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AnthropometrieVitalsDto)
  anthropometrie?: AnthropometrieVitalsDto;

  @ApiProperty({
    required: false,
    type: DouleurVitalsDto,
    description: 'Évaluation de la douleur',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => DouleurVitalsDto)
  douleur?: DouleurVitalsDto;

  @ApiProperty({
    required: false,
    example: "Pris pendant triage file d'attente",
    description: 'Notes supplémentaires',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({
    required: false,
    enum: [
      'WAITING_QUEUE_TRIAGE',
      'CONSULTATION',
      'HOSPITALIZATION_FOLLOWUP',
      'POST_TRIAGE',
    ],
    default: 'WAITING_QUEUE_TRIAGE',
    description: 'Source/contexte de saisie des constantes',
  })
  @IsOptional()
  @IsEnum([
    'WAITING_QUEUE_TRIAGE',
    'CONSULTATION',
    'HOSPITALIZATION_FOLLOWUP',
    'POST_TRIAGE',
  ])
  source?:
    | 'WAITING_QUEUE_TRIAGE'
    | 'CONSULTATION'
    | 'HOSPITALIZATION_FOLLOWUP'
    | 'POST_TRIAGE';
}
