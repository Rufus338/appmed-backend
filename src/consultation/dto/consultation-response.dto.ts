import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { PatientResponseDto } from '../../patient/dto/patient-response.dto';
import { Departement } from './create-consultation.dto';

export class OrdonnanceValideeDto {
  @ApiProperty() @Expose() nom!: string;
  @ApiProperty() @Expose() dosage!: string;
  @ApiProperty() @Expose() frequence!: string;
}

export class ConsultationResponseDto {
  @ApiProperty({ type: PatientResponseDto })
  @Expose()
  @Type(() => PatientResponseDto)
  patient!: PatientResponseDto;

  @ApiProperty()
  @Expose()
  id!: number;

  @ApiProperty()
  @Expose()
  patientId!: number;

  @ApiProperty()
  @Expose()
  userId!: number;

  @ApiProperty({ enum: Departement })
  @Expose()
  departement!: Departement;

  @ApiProperty()
  @Expose()
  nomMedecin!: string;

  @ApiProperty({ required: false })
  @Expose()
  plaintesPrincipales?: string;

  @ApiProperty({ required: false })
  @Expose()
  histoireMaladie?: string;

  @ApiProperty({ required: false })
  @Expose()
  antecedents?: string;

  @ApiProperty({ required: false })
  @Expose()
  complementAnamnese?: string;

  @ApiProperty({ required: false })
  @Expose()
  etatGeneral?: string;

  @ApiProperty({ required: false })
  @Expose()
  signesVitaux?: string;

  @ApiProperty({ required: false })
  @Expose()
  teteEtCou?: string;

  @ApiProperty({ required: false })
  @Expose()
  thorax?: string;

  @ApiProperty({ required: false })
  @Expose()
  abdomen?: string;

  @ApiProperty({ required: false })
  @Expose()
  membreSuperieur?: string;

  @ApiProperty({ required: false })
  @Expose()
  membreInferieur?: string;

  @ApiProperty({ required: false })
  @Expose()
  autresParticularites?: string;

  @ApiProperty({ required: false })
  @Expose()
  brouillonResumeIA?: string;

  @ApiProperty({ required: false })
  @Expose()
  hypothesesDiagnostiquesManuelles?: string;

  @ApiProperty({ required: false })
  @Expose()
  priseEnChargeManuelle?: string;

  @ApiProperty()
  @Expose()
  isValidated!: boolean;

  @ApiProperty({
    required: false,
    type: [OrdonnanceValideeDto],
    example: [{ nom: 'Paracétamol', dosage: '500mg', frequence: '3x/j' }],
  })
  @Expose()
  @Type(() => OrdonnanceValideeDto)
  ordonnanceValidee?: OrdonnanceValideeDto[];

  @ApiProperty({ required: false, type: [String] })
  @Expose()
  examensValides?: string[];

  @ApiProperty({ required: false, type: [String] })
  @Expose()
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, type: [String] })
  @Expose()
  examensSignificatifs?: string[];

  @ApiProperty({ required: false, type: [Object] })
  @Expose()
  ordonnances?: any[];

  @ApiProperty({ required: false, type: [Object] })
  @Expose()
  examens?: any[];

  @ApiProperty({ required: false, type: [Object] })
  @Expose()
  actesChirurgicaux?: any[];

  @ApiProperty()
  @Expose()
  createdAt!: Date;

  @ApiProperty()
  @Expose()
  updatedAt!: Date;
}
