import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsNumber, IsEnum, IsBoolean, IsString, ValidateNested, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

export class TensionArterielleDto {
  @ApiProperty({ required: false, example: 140 })
  @IsOptional()
  @IsNumber()
  systolique?: number;

  @ApiProperty({ required: false, example: 90 })
  @IsOptional()
  @IsNumber()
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

export class FrequenceCardiaqueDto {
  @ApiProperty({ required: false, example: 80 })
  @IsOptional()
  @IsNumber()
  valeur?: number;

  @ApiProperty({ required: false, enum: ['REGULIER', 'IRREGULIER'] })
  @IsOptional()
  @IsEnum(['REGULIER', 'IRREGULIER'])
  rythme?: 'REGULIER' | 'IRREGULIER';
}

export class FrequenceRespiratoireDto {
  @ApiProperty({ required: false, example: 16 })
  @IsOptional()
  @IsNumber()
  valeur?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  difficulte?: boolean;
}

export class TemperatureDto {
  @ApiProperty({ required: false, example: 37.2 })
  @IsOptional()
  @IsNumber()
  valeur?: number;

  @ApiProperty({ required: false, enum: ['RECTALE', 'BUCCALE', 'AXILLAIRE', 'AURICULAIRE', 'FRONTALE'] })
  @IsOptional()
  @IsEnum(['RECTALE', 'BUCCALE', 'AXILLAIRE', 'AURICULAIRE', 'FRONTALE'])
  voie?: 'RECTALE' | 'BUCCALE' | 'AXILLAIRE' | 'AURICULAIRE' | 'FRONTALE';
}

export class SaturationOxygeneDto {
  @ApiProperty({ required: false, example: 98 })
  @IsOptional()
  @IsNumber()
  valeur?: number;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  sousOxygene?: boolean;

  @ApiProperty({ required: false, example: 2 })
  @IsOptional()
  @IsNumber()
  debitOxygene?: number;
}

export class GlycemieDto {
  @ApiProperty({ required: false, example: 120 })
  @IsOptional()
  @IsNumber()
  valeur?: number;

  @ApiProperty({ required: false, enum: ['A_JEUN', 'POST_PRANDIAL', 'ALEATOIRE'] })
  @IsOptional()
  @IsEnum(['A_JEUN', 'POST_PRANDIAL', 'ALEATOIRE'])
  momentMesure?: 'A_JEUN' | 'POST_PRANDIAL' | 'ALEATOIRE';
}

export class DouleurDto {
  @ApiProperty({ required: false, example: 3, minimum: 0, maximum: 10 })
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiProperty({ required: false, example: 'Abdomen' })
  @IsOptional()
  @IsString()
  localisation?: string;

  @ApiProperty({ required: false, enum: ['AIGUE', 'CHRONIQUE', 'NEUROPATHIQUE', 'INFLAMMATOIRE'] })
  @IsOptional()
  @IsEnum(['AIGUE', 'CHRONIQUE', 'NEUROPATHIQUE', 'INFLAMMATOIRE'])
  type?: 'AIGUE' | 'CHRONIQUE' | 'NEUROPATHIQUE' | 'INFLAMMATOIRE';
}

export class SignesVitauxDto {
  @ApiProperty({ required: false, type: TensionArterielleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TensionArterielleDto)
  tensionArterielle?: TensionArterielleDto;

  @ApiProperty({ required: false, type: FrequenceCardiaqueDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => FrequenceCardiaqueDto)
  frequenceCardiaque?: FrequenceCardiaqueDto;

  @ApiProperty({ required: false, type: FrequenceRespiratoireDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => FrequenceRespiratoireDto)
  frequenceRespiratoire?: FrequenceRespiratoireDto;

  @ApiProperty({ required: false, type: TemperatureDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TemperatureDto)
  temperature?: TemperatureDto;

  @ApiProperty({ required: false, type: SaturationOxygeneDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SaturationOxygeneDto)
  saturationOxygene?: SaturationOxygeneDto;

  @ApiProperty({ required: false, type: GlycemieDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GlycemieDto)
  glycemie?: GlycemieDto;

  @ApiProperty({ required: false, type: DouleurDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DouleurDto)
  douleur?: DouleurDto;

  @ApiProperty({ required: false, example: 70 })
  @IsOptional()
  @IsNumber()
  poids?: number;

  @ApiProperty({ required: false, example: 170 })
  @IsOptional()
  @IsNumber()
  taille?: number;

  @ApiProperty({ required: false, example: 24.2 })
  @IsOptional()
  @IsNumber()
  imc?: number;
}

