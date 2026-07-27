import { IsOptional, IsString, IsArray, ValidateNested, IsEnum, IsIn, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamenStatus, ResultatStructure } from '../examens.entity';

export class FichierResultatDto {
  @IsString()
  nom!: string;

  @IsString()
  chemin!: string;

  @IsEnum(['PDF', 'IMAGE', 'DOCUMENT'])
  type!: 'PDF' | 'IMAGE' | 'DOCUMENT';

  @IsOptional()
  @IsString()
  description?: string;
}

/**
 * DTO pour un paramètre de résultat avec statut biologique (nouveau format structuré)
 */
export class ParametreResultatDto {
  @IsString()
  nom!: string;

  @IsString()
  valeur!: string;

  @IsOptional()
  @IsString()
  unite?: string;

  @IsOptional()
  @IsString()
  valeurNormale?: string;

  @IsIn(['NORMAL', 'ELEVE', 'FAIBLE'])
  statutBiologique!: 'NORMAL' | 'ELEVE' | 'FAIBLE';

  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class UpdateExamenResultatsDto {
  // ═══════════════════════════════════════════════
  // CHAMPS LEGACY (inchangés — compatibilité ascendante)
  // ═══════════════════════════════════════════════
  @IsOptional()
  @IsString()
  resultats?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  resultatsStructures?: ResultatStructure;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FichierResultatDto)
  fichiersResultats?: FichierResultatDto[];

  @IsOptional()
  @IsEnum(ExamenStatus)
  status?: ExamenStatus;

  @IsOptional()
  @IsString()
  notesInfirmieres?: string;

  // ═══════════════════════════════════════════════
  // NOUVEAUX CHAMPS — Résultats structurés (additifs)
  // ═══════════════════════════════════════════════

  /** Paramètres de résultat avec statut biologique (laboratoire) */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParametreResultatDto)
  parametresResultats?: ParametreResultatDto[];

  /** Compte rendu détaillé (imagerie) */
  @IsOptional()
  @IsString()
  compteRendu?: string;

  /** Conclusion médicale (imagerie) */
  @IsOptional()
  @IsString()
  conclusion?: string;

  /** Interprétation médicale */
  @IsOptional()
  @IsString()
  interpretation?: string;
}

