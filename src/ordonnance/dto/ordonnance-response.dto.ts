import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';

export class OrdonnanceResponseDto {
  @Expose()
  @ApiProperty()
  id!: number;

  @Expose()
  @Transform(({ obj }) => (obj?.consultation?.id ?? obj?.consultationId))
  @ApiProperty()
  consultationId!: number;

  @Expose()
  @ApiProperty({ required: false })
  hospitalizationId?: number;

  @Expose()
  @ApiProperty({ required: false })
  hospitalizationFollowUpId?: number;

  @Expose()
  @ApiProperty({
    type: [Object],
    example: [
      {
        nom: 'Augmentin',
        forme: 'Comprimé pelliculé',
        frequence: '2 fois par jour',
        dci: 'Amoxicilline + Acide clavulanique',
        dosage: '1g/125mg',
        duree: '7 jours',
        voieAdministration: 'Orale',
        indication: 'Infection bactérienne des voies respiratoires'
      },
    ],
  })
  medicaments!: {
    nom: string;
    forme: string;
    frequence: string;
    dci?: string;
    dosage?: string;
    duree?: string;
    voieAdministration?: string;
    indication?: string;
  }[];

  @Expose()
  @ApiProperty({ required: false })
  remarques?: string;

  @Expose()
  @ApiProperty({ required: false })
  validatedAt?: Date;

  @Expose()
  @ApiProperty({ required: false })
  commentaireValidation?: string;

  @Expose()
  @ApiProperty()
  createdAt!: Date;

  @Expose()
  @ApiProperty()
  updatedAt!: Date;

  @Expose()
  @ApiProperty({ description: "Origine de l'ordonnance: consultation ou hospitalisation" })
  origin!: 'consultation' | 'hospitalisation';

  @Expose()
  @ApiProperty({ required: false })
  patientId?: number | null;

  @Expose()
  @ApiProperty({ required: false })
  patientFirstName?: string | null;

  @Expose()
  @ApiProperty({ required: false })
  patientLastName?: string | null;

  @Expose()
  @ApiProperty({ required: false })
  patientFullName?: string | null;

  @Expose()
  @ApiProperty({ required: false, description: 'Nom complet du prescripteur' })
  prescriberFullName?: string | null;

  @Expose()
  @ApiProperty({ required: false, description: 'Rôle principal du prescripteur' })
  prescriberRole?: string | null;

  @Expose()
  @ApiProperty({ required: false, description: 'ID du membership prescripteur' })
  prescriberMembershipId?: string | null;

  @Expose()
  @ApiProperty({ required: false, description: 'Nom de la structure/hôpital' })
  structureName?: string | null;

  @Expose()
  @ApiProperty({ required: false, enum: ['NON_DISPENSEE', 'PARTIELLEMENT', 'TOTALEMENT'], description: 'Statut de dispensation de cette ordonnance' })
  statutDispensation?: 'NON_DISPENSEE' | 'PARTIELLEMENT' | 'TOTALEMENT' | null;
}
