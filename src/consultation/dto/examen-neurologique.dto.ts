import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsEnum, IsNumber, ValidateNested, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

export class ConscienceDto {
  @ApiProperty({ required: false, enum: ['CONSCIENT', 'SOMNOLENT', 'STUPOREUX', 'COMATEUX'] })
  @IsOptional()
  @IsEnum(['CONSCIENT', 'SOMNOLENT', 'STUPOREUX', 'COMATEUX'])
  niveau?: 'CONSCIENT' | 'SOMNOLENT' | 'STUPOREUX' | 'COMATEUX';

  @ApiProperty({ required: false, example: 'Patient orienté dans le temps et l\'espace' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class NerfsCraniensDto {
  @ApiProperty({ required: false, example: 'Normaux' })
  @IsOptional()
  @IsString()
  olfactif?: string;

  @ApiProperty({ required: false, example: 'Acuité normale, champs visuels intacts' })
  @IsOptional()
  @IsString()
  optique?: string;

  @ApiProperty({ required: false, example: 'Mouvements oculaires normaux' })
  @IsOptional()
  @IsString()
  oculomoteur?: string;

  @ApiProperty({ required: false, example: 'Pupilles isocores, réactives' })
  @IsOptional()
  @IsString()
  trochleaire?: string;

  @ApiProperty({ required: false, example: 'Sensibilité faciale normale' })
  @IsOptional()
  @IsString()
  trijumeau?: string;

  @ApiProperty({ required: false, example: 'Abduction normale' })
  @IsOptional()
  @IsString()
  abducens?: string;

  @ApiProperty({ required: false, example: 'Symétrie faciale normale' })
  @IsOptional()
  @IsString()
  facial?: string;

  @ApiProperty({ required: false, example: 'Audition normale' })
  @IsOptional()
  @IsString()
  vestibulocochleaire?: string;

  @ApiProperty({ required: false, example: 'Déglutition normale' })
  @IsOptional()
  @IsString()
  glossoPharyngien?: string;

  @ApiProperty({ required: false, example: 'Voix normale' })
  @IsOptional()
  @IsString()
  pneumogastrique?: string;

  @ApiProperty({ required: false, example: 'Élévation de l\'épaule normale' })
  @IsOptional()
  @IsString()
  spinal?: string;

  @ApiProperty({ required: false, example: 'Mouvements de la langue normaux' })
  @IsOptional()
  @IsString()
  hypoglosse?: string;
}

export class MotriciteDto {
  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  force?: string;

  @ApiProperty({ required: false, example: 'Symétrique' })
  @IsOptional()
  @IsString()
  tonus?: string;

  @ApiProperty({ required: false, example: 'Normaux' })
  @IsOptional()
  @IsString()
  reflexes?: string;

  @ApiProperty({ required: false, example: 'Aucun' })
  @IsOptional()
  @IsString()
  tremblements?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  fasciculations?: string;
}

export class SensibiliteDto {
  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  tactile?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  douloureuse?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  thermique?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  vibratoire?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  proprioceptive?: string;
}

export class CoordinationDto {
  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  indexNez?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  talonGenou?: string;

  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  diadochokinesie?: string;
}

export class MarcheDto {
  @ApiProperty({ required: false, example: 'Normale' })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiProperty({ required: false, example: 'Stable' })
  @IsOptional()
  @IsString()
  stabilite?: string;

  @ApiProperty({ required: false, example: 'Aucune' })
  @IsOptional()
  @IsString()
  anomalie?: string;
}

export class ExamenNeurologiqueDto {
  @ApiProperty({ required: false, type: ConscienceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ConscienceDto)
  conscience?: ConscienceDto;

  @ApiProperty({ required: false, type: NerfsCraniensDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NerfsCraniensDto)
  nerfsCraniens?: NerfsCraniensDto;

  @ApiProperty({ required: false, type: MotriciteDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => MotriciteDto)
  motricite?: MotriciteDto;

  @ApiProperty({ required: false, type: SensibiliteDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SensibiliteDto)
  sensibilite?: SensibiliteDto;

  @ApiProperty({ required: false, type: CoordinationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CoordinationDto)
  coordination?: CoordinationDto;

  @ApiProperty({ required: false, type: MarcheDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => MarcheDto)
  marche?: MarcheDto;

  // ===== NOUVEAUX CHAMPS (FRONTEND) =====
  
  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  reflexes?: any; // ExamenReflexesDto à créer

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  langage?: any; // ExamenLangageDto à créer

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  signesMeninges?: any; // SignesMeningesDto à créer

  @ApiProperty({ required: false, example: 'Examen neurologique normal' })
  @IsOptional()
  @IsString()
  conclusion?: string;

  @ApiProperty({ required: false, example: ['Anomalie 1', 'Anomalie 2'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  anomaliesSignificatives?: string[]; // Changé de anomalies (string) à anomaliesSignificatives (string[])
}



