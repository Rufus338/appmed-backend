import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ExamenType, ExamenNature } from '../examens.entity';

export class ExamensResponseDto {
  @ApiProperty({ description: 'Identifiant unique de l\'examen' })
  @Expose()
  id!: number;

  @ApiProperty({ description: 'Identifiant de la consultation associée' })
  @Expose()
  consultationId!: number;

  @ApiProperty({ description: "Identifiant de l'hospitalisation associée", required: false })
  @Expose()
  hospitalisationId?: number;

  @ApiProperty({ description: "Identifiant du suivi d'hospitalisation associé", required: false })
  @Expose()
  hospitalizationFollowUpId?: number;

  @ApiProperty({ description: 'Identifiant du patient' })
  @Expose()
  patientId!: number;

  @ApiProperty({ required: false, description: 'Prénom du patient' })
  @Expose()
  patientFirstName?: string | null;

  @ApiProperty({ required: false, description: 'Nom du patient' })
  @Expose()
  patientLastName?: string | null;

  @ApiProperty({ required: false, description: 'Nom complet du patient' })
  @Expose()
  patientFullName?: string | null;

  @ApiProperty({ required: false, description: 'Nom du client externe (si pas de patient)' })
  @Expose()
  nomClient?: string | null;

  @ApiProperty({ required: false, description: 'Téléphone du client externe' })
  @Expose()
  telephoneClient?: string | null;

  @ApiProperty({ required: false, description: 'Prescription externe' })
  @Expose()
  estPrescriptionExterne?: boolean;

  @ApiProperty({ required: false, description: 'Source de la prescription externe' })
  @Expose()
  sourceExterne?: string | null;

  @ApiProperty({ description: "Origine de l'examen: consultation ou hospitalisation" })
  @Expose()
  origin!: 'consultation' | 'hospitalisation';

  @ApiProperty({
    enum: ExamenType,
    description: 'Type d\'examen simplifié',
  })
  @Expose()
  type!: ExamenType;

  @ApiProperty({
    enum: ExamenNature,
    description: 'Nature de l\'examen simplifiée',
  })
  @Expose()
  nature!: ExamenNature;

  @ApiProperty({ required: false, description: 'Description de l\'examen' })
  @Expose()
  description?: string;

  @ApiProperty({ required: false, description: 'Statut de l\'examen' })
  @Expose()
  status?: string;

  @ApiProperty({ required: false, description: 'Priorité de l\'examen' })
  @Expose()
  priorite?: string;

  @ApiProperty({ required: false, description: 'Date de prescription' })
  @Expose()
  datePrescription?: Date;

  @ApiProperty({ required: false, description: 'Date prévue de réalisation' })
  @Expose()
  datePrevue?: Date;

  @ApiProperty({ required: false, description: 'Instructions spéciales' })
  @Expose()
  instructions?: string;

  @ApiProperty({ required: false, description: 'Prix de l\'examen' })
  @Expose()
  prix?: number;

  @ApiProperty({ required: false, description: 'Code de l\'examen' })
  @Expose()
  code?: string;

  @ApiProperty({ required: false, description: 'Indique si l\'examen est entièrement réglé' })
  @Expose()
  isPayee?: boolean;
  @ApiProperty({ required: false, enum: ['PAYE', 'PARTIEL', 'NON_PAYE'], description: 'Statut de paiement détaillé' })
  @Expose()
  statutPaiement?: 'PAYE' | 'PARTIEL' | 'NON_PAYE';
  // ========================================
  // SECTION RÉSULTATS
  // ========================================

  @ApiProperty({ required: false, description: 'Date de réalisation' })
  @Expose()
  dateRealisation?: Date;

  @ApiProperty({ required: false, description: 'Date de réception des résultats' })
  @Expose()
  dateReceptionResultats?: Date;

  @ApiProperty({ required: false, description: 'Résultats structurés' })
  @Expose()
  resultatsStructures?: any;

  @ApiProperty({ required: false, description: 'Résultats textuels' })
  @Expose()
  resultats?: string;

  @ApiProperty({
    required: false,
    description: 'Indique que des résultats (structurés, texte ou fichiers) sont disponibles',
  })
  @Expose()
  resultatsDisponibles?: boolean;

  @ApiProperty({ required: false, description: 'Fichier associé' })
  @Expose()
  fichier?: string;

  @ApiProperty({
    required: false,
    description: 'Fichiers de résultats (PDF, images, documents)',
    type: () => [Object],
  })
  @Expose()
  fichiersResultats?: {
    nom: string;
    chemin: string;
    type: 'PDF' | 'IMAGE' | 'DOCUMENT';
    taille: number;
    dateUpload: Date;
    description?: string;
  }[];

  // ========================================
  // SECTION VALIDATION MÉDICALE
  // ========================================

  @ApiProperty({ description: 'Indique si l\'examen a été validé par le médecin' })
  @Expose()
  isValidated!: boolean;

  @ApiProperty({ required: false, description: 'Date de validation' })
  @Expose()
  validatedAt?: Date;

  @ApiProperty({ required: false, description: 'Diagnostics confirmés' })
  @Expose()
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, description: 'Prise en charge' })
  @Expose()
  priseEnCharge?: string;

  // ========================================
  // SECTION INTERPRÉTATION IA
  // ========================================

  @ApiProperty({ required: false, description: 'Interprétation IA' })
  @Expose()
  interpretationIA?: any;

  // ========================================
  // SECTION OBSERVATIONS INFIRMIÈRES
  // ========================================

  @ApiProperty({ required: false, description: 'Notes infirmières' })
  @Expose()
  notesInfirmieres?: string;

  // ========================================
  // SECTION TIMESTAMPS
  // ========================================

  @ApiProperty({ description: 'Date de création de l\'examen' })
  @Expose()
  createdAt!: Date;

  @ApiProperty({ description: 'Date de dernière mise à jour de l\'examen' })
  @Expose()
  updatedAt!: Date;
}
