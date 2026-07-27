import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MedicamentDto {
  @ApiPropertyOptional({ description: 'ID du médicament dans le catalogue' })
  @IsOptional()
  medicamentId?: number;

  @ApiPropertyOptional({ description: 'Quantité prescrite (pour auto-dispensation)' })
  @IsOptional()
  quantite?: number;

  @ApiProperty({ description: 'Nom commercial du médicament' })
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @ApiPropertyOptional({ description: 'Dénomination Commune Internationale' })
  @IsOptional()
  @IsString()
  dci?: string;

  @ApiProperty({ description: 'Forme pharmaceutique (comprimé, sirop, etc.)' })
  @IsString()
  @IsNotEmpty()
  forme!: string;

  @ApiPropertyOptional({ description: 'Dosage du médicament (ex: 500mg, 10mg/ml)' })
  @IsOptional()
  @IsString()
  dosage?: string;

  @ApiProperty({ description: 'Fréquence d\'administration (ex: 2x/jour)' })
  @IsString()
  @IsNotEmpty()
  frequence!: string;

  @ApiPropertyOptional({ description: 'Durée du traitement (ex: 7 jours)' })
  @IsOptional()
  @IsString()
  duree?: string;

  @ApiPropertyOptional({ description: 'Voie d\'administration (orale, IV, IM, etc.)' })
  @IsOptional()
  @IsString()
  voieAdministration?: string;

  @ApiPropertyOptional({ description: 'Indication thérapeutique' })
  @IsOptional()
  @IsString()
  indication?: string;
}
