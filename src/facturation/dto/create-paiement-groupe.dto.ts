import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ModePaiement } from '../paiement.entity';

/**
 * Allocation d'un paiement groupé sur UNE facture.
 * - `montant` absent → on paie tout le reste dû de la facture.
 * - `ligneFactureId` → paiement ciblé sur une ligne (examen, médicament…).
 */
export class PaiementAllocationDto {
  @IsNotEmpty()
  @IsNumber()
  factureId!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  montant?: number;

  @IsOptional()
  @IsNumber()
  ligneFactureId?: number;

  /**
   * ✅ Sélection ligne par ligne dans le groupé (examens, médicaments…).
   * - 1 seule ligne → paiement ciblé sur cette ligne ;
   * - plusieurs lignes → paiement de la somme de leur reste dû.
   */
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  ligneFactureIds?: number[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  montantAssurance?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  montantCaution?: number;
}

/**
 * Paiement groupé : plusieurs factures d'un même patient réglées en une fois.
 * La logique d'une facture reste inchangée (assurance → caution → direct),
 * chaque allocation est simplement exécutée dans la même transaction.
 */
export class CreatePaiementGroupeDto {
  @IsNotEmpty()
  @IsNumber()
  patientId!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaiementAllocationDto)
  allocations!: PaiementAllocationDto[];

  @IsDateString()
  datePaiement!: string;

  @IsEnum(ModePaiement)
  modePaiement!: ModePaiement;

  @IsOptional()
  @IsBoolean()
  useCaution?: boolean;

  @IsOptional()
  @IsNumber()
  assuranceId?: number;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsNumber()
  montantEnFC?: number;
}
