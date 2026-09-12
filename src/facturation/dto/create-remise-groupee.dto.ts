import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { TypeRemise } from '../remise.entity';

/**
 * Remise appliquée à plusieurs factures en une seule opération.
 * La règle métier de la remise (auteur tracé, non payée) est appliquée
 * facture par facture par le service.
 */
export class CreateRemiseGroupeeDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsNumber({}, { each: true })
  factureIds!: number[];

  @IsEnum(TypeRemise)
  type!: TypeRemise;

  @IsNumber()
  @Min(0)
  valeur!: number;

  @IsOptional()
  @IsString()
  motif?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
