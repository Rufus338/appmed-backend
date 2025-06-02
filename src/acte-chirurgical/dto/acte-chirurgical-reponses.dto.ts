import { Expose } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class ActeChirurgicalResponseDto {
  @ApiProperty({ description: 'Identifiant unique de l’acte chirurgical' })
  @Expose()
  id!: number;

  @ApiProperty({ description: 'Identifiant de la consultation associée' })
  @Expose()
  consultationId!: number;

  @ApiProperty({ description: 'Identifiant du patient associé' })
  @Expose()
  patientId!: number;

  @ApiProperty({ description: 'Protocole opératoire détaillé' })
  @Expose()
  protocol!: string;

  @ApiProperty({ description: 'Nom du chirurgien principal' })
  @Expose()
  chirurgienPrincipal!: string;

  @ApiProperty({ required: false, description: 'Liste des assistants' })
  @Expose()
  assistants?: string[];

  @ApiProperty({ description: 'Résumé post-opératoire validé par le médecin' })
  @Expose()
  postOperatoire!: string;

  @ApiProperty({ description: 'Indique si l’acte a été validé' })
  @Expose()
  isValidated!: boolean;

  @ApiProperty({ description: 'Date de création de l’acte chirurgical' })
  @Expose()
  createdAt!: Date;

  @ApiProperty({
    description: 'Date de dernière mise à jour de l’acte chirurgical',
  })
  @Expose()
  updatedAt!: Date;
}
