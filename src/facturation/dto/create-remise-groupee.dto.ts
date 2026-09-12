import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { TypeRemise } from '../remise.entity';

/**
 * Remise appliquée à plusieurs factures en une seule opération.
 *
 * Deux modes :
 *  - `montantGlobal` : remise globale ventilée automatiquement sur les
 *    factures (`repartition` = PROPORTIONNELLE ou EGALE) ;
 *  - `type` + `valeur` : remise (pourcentage ou montant fixe) appliquée
 *    à chaque facture.
 */
export class CreateRemiseGroupeeDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsNumber({}, { each: true })
  factureIds!: number[];

  /** Remise globale à ventiler sur le lot. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  montantGlobal?: number;

  /** Mode de ventilation de la remise globale (défaut : PROPORTIONNELLE). */
  @IsOptional()
  @IsIn(['PROPORTIONNELLE', 'EGALE'])
  repartition?: 'PROPORTIONNELLE' | 'EGALE';

  /** Mode par facture. Requis si `montantGlobal` n'est pas fourni. */
  @IsOptional()
  @IsEnum(TypeRemise)
  type?: TypeRemise;

  @IsOptional()
  @IsNumber()
  @Min(0)
  valeur?: number;

  @IsOptional()
  @IsString()
  motif?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
