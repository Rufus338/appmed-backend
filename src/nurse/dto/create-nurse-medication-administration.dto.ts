import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
  IsInt,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { MedicationAdministrationStatus } from '../nurse-medication-administration.entity';

export class CreateNurseMedicationAdministrationDto {
  @ApiProperty({
    description: "ID de l'ordonnance",
    example: 1,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  ordonnanceId!: number;

  @ApiProperty({
    description: 'ID du patient',
    example: 1,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  patientId!: number;

  @ApiProperty({
    description: 'Nom du médicament administré',
    example: 'Paracétamol 500mg',
  })
  @IsNotEmpty()
  @IsString()
  medicationName!: string;

  @ApiProperty({
    description: 'Dose administrée',
    example: '1 comprimé',
  })
  @IsNotEmpty()
  @IsString()
  doseDonnee!: string;

  @ApiProperty({
    description: "Heure d'administration",
    example: '2024-01-15T08:00:00.000Z',
  })
  @IsNotEmpty()
  @IsDateString()
  heureAdministration!: string;

  @ApiPropertyOptional({
    description: "Heure prescrite pour l'administration",
    example: '2024-01-15T08:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  heurePrescrite?: string;

  @ApiPropertyOptional({
    description: "Statut de l'administration",
    enum: MedicationAdministrationStatus,
    default: MedicationAdministrationStatus.ADMINISTERED,
  })
  @IsOptional()
  @IsEnum(MedicationAdministrationStatus)
  statut?: MedicationAdministrationStatus =
    MedicationAdministrationStatus.ADMINISTERED;

  @ApiPropertyOptional({
    description: "Remarques sur l'administration",
    example: 'Patient a bien toléré le médicament',
  })
  @IsOptional()
  @IsString()
  remarque?: string;

  @ApiPropertyOptional({
    description: "Voie d'administration",
    example: 'Orale',
  })
  @IsOptional()
  @IsString()
  voieAdministration?: string;

  @ApiPropertyOptional({
    description: 'Numéro de lot du médicament',
    example: 'LOT12345',
  })
  @IsOptional()
  @IsString()
  lotMedicament?: string;

  @ApiPropertyOptional({
    description: 'Date de péremption',
    example: '2025-12-31',
  })
  @IsOptional()
  @IsDateString()
  datePeremption?: string;

  @ApiPropertyOptional({
    description: 'Raisons du refus (si applicable)',
    example: 'Patient refuse en raison de nausées',
  })
  @IsOptional()
  @IsString()
  raisonsRefus?: string;

  @ApiPropertyOptional({
    description: 'Effets secondaires observés',
    example: 'Aucun effet secondaire observé',
  })
  @IsOptional()
  @IsString()
  effetsSecondaires?: string;
}
