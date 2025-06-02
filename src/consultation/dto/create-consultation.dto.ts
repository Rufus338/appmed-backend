import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum Departement {
  MEDECINE_INTERNE = 'Médecine Interne',
  PEDIATRIE = 'Pédiatrie',
  GYNECO_OBSTETRIQUE = 'Gynéco-Obstétrique',
  CHIRURGIE = 'Chirurgie',
  ORL = 'ORL',
  OPHTALMOLOGIE = 'Ophtalmologie',
  DERMATOLOGIE = 'Dermatologie',
  NEUROLOGIE = 'Neurologie',
  PSYCHIATRIE = 'Psychiatrie',
  ONCOLOGIE = 'Oncologie',
  ANESTHESIE = 'Anesthésie-Réanimation',
  STOMATOLOGIE = 'Stomatologie',
  DENTISTERIE = 'Dentisterie',
  KINESITHERAPIE = 'Kinésithérapie',
  URGENCES = 'Urgences',
  AUTRE = 'Autre',
}

export class CreateConsultationDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  patientId!: number;

  @ApiProperty({ enum: Departement })
  @IsEnum(Departement)
  departement!: Departement;

  @ApiProperty({ example: 'Dr. Mutombo' })
  @IsString()
  nomMedecin!: string;

  @ApiProperty({ example: 'Fièvre persistante', required: false })
  @IsOptional()
  @IsString()
  plaintesPrincipales?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  histoireMaladie?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  antecedents?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  complementAnamnese?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  etatGeneral?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  signesVitaux?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  teteEtCou?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  thorax?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  abdomen?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  membreSuperieur?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  membreInferieur?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  autresParticularites?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  brouillonResumeIA?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  hypothesesDiagnostiquesManuelles?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  priseEnChargeManuelle?: string;
}
