import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ExamenType } from '../examens.entity';
import { ExamenComplementaireDto } from './valider-examen.dto';
import { OrdonnanceDto } from './valider-examen.dto';

export class ExamensResponseDto {
  @ApiProperty({ description: 'Identifiant unique de l’examen' })
  @Expose()
  id!: number;

  @ApiProperty({ description: 'Identifiant de la consultation associée' })
  @Expose()
  consultationId!: number;

  @ApiProperty({
    description: 'Identifiant de l’utilisateur ayant créé l’examen',
  })
  @Expose()
  userId!: number;

  @ApiProperty({
    enum: ExamenType,
    description: 'Type d’examen (Labo, Imagerie, etc.)',
  })
  @Expose()
  type!: ExamenType;

  @ApiProperty({
    description: 'Nature exacte de l’examen (ex: Hématologie, Radiologie)',
  })
  @Expose()
  nature!: string;

  @ApiProperty({
    description: 'Élément recherché (ex: CRP, Glycémie, Scanner cérébral)',
  })
  @Expose()
  elementRecherche!: string;

  @ApiProperty({ required: false, description: 'Informations complémentaires' })
  @Expose()
  description?: string;

  @ApiProperty({ required: false, description: 'Résultat de l’examen' })
  @Expose()
  resultats?: string;

  @ApiProperty({
    required: false,
    description: 'URL du fichier joint (PDF, image, etc.)',
    example: 'uploads/analyses/crp_26-04.pdf',
  })
  @Expose()
  fichier?: string;

  @ApiProperty({
    required: false,
    description: 'Interprétation IA brute (structure JSON optionnelle)',
    type: Object,
  })
  @Expose()
  interpretationIA?: any; // Remplace "any" par un type dédié si besoin

  @ApiProperty({
    required: false,
    description: 'Diagnostics confirmés (liste de chaînes)',
    type: [String],
  })
  @Expose()
  diagnosticsConfirmes?: string[];

  @ApiProperty({
    required: false,
    description: 'Prise en charge manuelle (texte libre)',
  })
  @Expose()
  priseEnChargeManuelle?: string;

  @ApiProperty({
    required: false,
    description: 'Examens complémentaires validés',
    type: [ExamenComplementaireDto],
  })
  @Expose()
  @Type(() => ExamenComplementaireDto)
  examensComplementairesValides?: ExamenComplementaireDto[];

  @ApiProperty({
    required: false,
    description: 'Ordonnance validée',
    type: [OrdonnanceDto],
  })
  @Expose()
  @Type(() => OrdonnanceDto)
  ordonnanceValidee?: OrdonnanceDto[];

  @ApiProperty({
    description: 'Indique si l’examen a été validé par le médecin',
  })
  @Expose()
  isValidated!: boolean;

  @ApiProperty({ description: 'Date de création de l’examen' })
  @Expose()
  createdAt!: Date;

  @ApiProperty({ description: 'Date de dernière mise à jour de l’examen' })
  @Expose()
  updatedAt!: Date;
}
