import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
  IsInt,
  IsBoolean,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ObservationParameterType,
  ObservationSeverity,
} from '../nurse-observation.entity';

export class CreateNurseObservationDto {
  @ApiProperty({
    description: 'ID du patient',
    example: 1,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  patientId!: number;

  @ApiProperty({
    description: 'Type de paramètre observé',
    enum: ObservationParameterType,
    example: ObservationParameterType.TEMPERATURE,
  })
  @IsNotEmpty()
  @IsEnum(ObservationParameterType)
  parametre!: ObservationParameterType;

  @ApiProperty({
    description: 'Valeur mesurée',
    example: '36.8',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  valeur!: string;

  @ApiPropertyOptional({
    description: 'Unité de mesure',
    example: '°C',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  unite?: string;

  @ApiProperty({
    description: "Date et heure de l'observation",
    example: '2024-01-15T10:30:00.000Z',
  })
  @IsNotEmpty()
  @IsDateString()
  dateTime!: string;

  @ApiPropertyOptional({
    description: 'Méthode de mesure utilisée',
    example: 'Thermomètre frontal',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  methodeMessure?: string;

  @ApiPropertyOptional({
    description: 'Équipement utilisé pour la mesure',
    example: 'Thermomètre Braun ThermoScan',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  equipementUtilise?: string;

  @ApiPropertyOptional({
    description: 'Commentaires additionnels',
    example: 'Patient fiévreux depuis ce matin',
  })
  @IsOptional()
  @IsString()
  commentaires?: string;

  @ApiPropertyOptional({
    description: 'Valeur anormale',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean = false;

  @ApiPropertyOptional({
    description: "Sévérité de l'observation",
    enum: ObservationSeverity,
    default: ObservationSeverity.NORMAL,
  })
  @IsOptional()
  @IsEnum(ObservationSeverity)
  severity?: ObservationSeverity = ObservationSeverity.NORMAL;

  @ApiPropertyOptional({
    description: 'Valeur de référence normale',
    example: '36.1 - 37.2°C',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  valeurReference?: string;

  @ApiPropertyOptional({
    description: "Actions entreprises suite à l'observation",
    example: 'Administration de paracétamol',
  })
  @IsOptional()
  @IsString()
  actionsEntreprises?: string;

  @ApiPropertyOptional({
    description: 'Contexte de la mesure',
    example: 'Au repos, après repas',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contexteMesure?: string;
}
