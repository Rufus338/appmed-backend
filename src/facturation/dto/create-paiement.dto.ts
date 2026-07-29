import {
  IsNumber,
  IsNotEmpty,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsBoolean,
  Min,
} from 'class-validator';
import { ModePaiement } from '../paiement.entity';

export class CreatePaiementDto {
  @IsNotEmpty()
  @IsNumber()
  factureId!: number;

  @IsOptional()
  @IsNumber()
  ligneFactureId?: number;

  @IsDateString()
  datePaiement!: string;

  @IsNumber()
  @Min(0.01)
  montant!: number;

  @IsEnum(ModePaiement)
  modePaiement!: ModePaiement;

  @IsOptional()
  @IsBoolean()
  useCaution?: boolean; // ✅ Utiliser la caution disponible

  @IsOptional()
  @IsNumber()
  assuranceId?: number; // ✅ ID de l'assurance à appliquer

  @IsOptional()
  @IsNumber()
  montantCaution?: number; // ✅ Montant prélevé sur la caution

  @IsOptional()
  @IsNumber()
  montantAssurance?: number; // ✅ Montant couvert par l'assurance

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

