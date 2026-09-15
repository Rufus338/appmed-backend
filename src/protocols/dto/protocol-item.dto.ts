import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProtocolItemDto {
  @ApiPropertyOptional({ description: 'ID du médicament du catalogue pharmacie' })
  @IsOptional()
  @IsInt()
  medicamentId?: number;

  @ApiPropertyOptional({ description: 'Nom du médicament (si absent du catalogue)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nom?: string;

  @ApiPropertyOptional({ description: 'Forme pharmaceutique' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  forme?: string;

  @ApiPropertyOptional({ description: "Ordre d'affichage" })
  @IsOptional()
  @IsInt()
  @Min(0)
  ordre?: number;

  @ApiPropertyOptional({ description: 'Dose (ex: 500, "1 comprimé")' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dose?: string;

  @ApiPropertyOptional({ description: 'Unité de dose (mg, g, UI, comprimé...)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  doseUnite?: string;

  @ApiPropertyOptional({ description: "Voie d'administration" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  voieAdministration?: string;

  @ApiProperty({ description: 'Fréquence (ex: 2x/jour) — obligatoire' })
  @IsString()
  @MaxLength(100)
  frequence!: string;

  @ApiPropertyOptional({ description: 'Durée (ex: 3)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  duree?: string;

  @ApiPropertyOptional({ description: 'Unité de durée (jours, semaines...)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  dureeUnite?: string;

  @ApiPropertyOptional({ description: 'Quantité prescrite' })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantite?: number;

  @ApiPropertyOptional({ description: 'Instructions complémentaires' })
  @IsOptional()
  @IsString()
  instructions?: string;
}
