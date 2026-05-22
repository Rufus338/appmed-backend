import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsDate,
  IsNumber,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { FollowUpType } from '../hospitalization-followup.entity';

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

  @ApiProperty({ enum: FollowUpType, default: FollowUpType.ROUTINE })
  @IsEnum(FollowUpType)
  @IsOptional()
  type?: FollowUpType;

  @ApiProperty({ example: 'Patient stable, observation continue' })
  @IsString()
  @IsNotEmpty()
  notes!: string;

  // Constantes vitales
  @ApiProperty({ required: false, minimum: 34, maximum: 43 })
  @IsNumber()
  @Min(34)
  @Max(43)
  @IsOptional()
  temperature?: number;

  @ApiProperty({ example: '120/80', required: false })
  @IsString()
  @IsOptional()
  bloodPressure?: string;

  @ApiProperty({ required: false, minimum: 30, maximum: 220 })
  @IsInt()
  @Min(30)
  @Max(220)
  @IsOptional()
  heartRate?: number;

  @ApiProperty({ required: false, minimum: 8, maximum: 40 })
  @IsInt()
  @Min(8)
  @Max(40)
  @IsOptional()
  respiratoryRate?: number;

  @ApiProperty({ required: false, minimum: 70, maximum: 100 })
  @IsNumber()
  @Min(70)
  @Max(100)
  @IsOptional()
  oxygenSaturation?: number;

  @ApiProperty({ required: false, minimum: 0, maximum: 30 })
  @IsNumber()
  @Min(0)
  @Max(30)
  @IsOptional()
  glucoseLevel?: number;

  @ApiProperty({ example: '3/10', required: false })
  @IsString()
  @IsOptional()
  painLevel?: string;

  // Administration de médicaments
  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  medicationAdministered?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  medicationNotes?: string;

  // Soins prodigués
  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  careProvided?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  careNotes?: string;

  // État du patient
  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  patientState?: string;

  @ApiProperty({ default: false })
  @IsBoolean()
  @IsOptional()
  alertDoctor?: boolean;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  alertReason?: string;

  // ========================================
  // SECTION ANALYSE IA
  // ========================================
  @ApiProperty({ 
    required: false,
    description: 'Résultat de l\'analyse IA du suivi',
    example: {
      resumeCas: 'Patient stable avec amélioration des paramètres vitaux',
      evaluation: {
        gravite: 'MODEREE',
        urgence: 'BASSE',
        evolution: 'AMELIORATION'
      },
      diagnosticsSuggeres: [
        {
          diagnostic: 'Infection urinaire',
          probabilite: 75,
          arguments: 'Leucocyturie positive, fièvre modérée'
        }
      ],
      recommandations: [
        {
          action: 'Continuer l\'antibiothérapie',
          priorite: 'HAUTE',
          delai: 'Immédiat'
        }
      ],
      alertes: ['Surveiller la température'],
      versionAlgorithme: '1.2.0',
      dateAnalyse: '2024-01-15T10:30:00Z',
      scoreConfiance: 85
    }
  })
  @IsOptional()
  analyseIA?: {
    resumeCas: string;
    evaluation: {
      gravite: 'FAIBLE' | 'MODEREE' | 'ELEVEE' | 'CRITIQUE';
      urgence: 'BASSE' | 'MOYENNE' | 'HAUTE' | 'CRITIQUE';
      evolution: 'AMELIORATION' | 'STABILISATION' | 'AGGRAVATION';
    };
    diagnosticsSuggeres?: {
      diagnostic: string;
      probabilite: number;
      arguments: string;
    }[];
    recommandations?: {
      action: string;
      priorite: 'BASSE' | 'MOYENNE' | 'HAUTE' | 'CRITIQUE';
      delai: string;
    }[];
    alertes?: string[];
    versionAlgorithme: string;
    dateAnalyse: Date;
    scoreConfiance: number;
  };
} 