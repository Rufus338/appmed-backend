import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  Min,
} from 'class-validator';
import {
  MedicamentType,
  CategorieMedicament,
  VoieAdministration,
} from '../medicament.entity';

export class CreateMedicamentDto {
  @IsNotEmpty()
  @IsString()
  nom!: string;

  @IsNotEmpty()
  @IsString()
  dci!: string;

  @IsNotEmpty()
  @IsString()
  forme!: string;

  @IsOptional()
  @IsString()
  dosage?: string;

  @IsOptional()
  @IsString()
  unite?: string;

  @IsOptional()
  @IsEnum(MedicamentType)
  type?: MedicamentType;

  @IsOptional()
  @IsEnum(CategorieMedicament)
  categorie?: CategorieMedicament;

  @IsOptional()
  @IsEnum(VoieAdministration)
  voieAdministration?: VoieAdministration;

  @IsOptional()
  @IsBoolean()
  prescriptionObligatoire?: boolean;

  @IsOptional()
  @IsBoolean()
  stupéfiant?: boolean;

  @IsOptional()
  @IsBoolean()
  psychotrope?: boolean;

  @IsOptional()
  @IsString()
  numeroAutorisation?: string;

  @IsOptional()
  @IsString()
  laboratoire?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixAchat?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixVente?: number;

  // ✅ Devise des prix (FC, USD, EUR, FCFA)
  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  codeBarre?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  seuilMinimum?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  // --- Stock initial (facultatif) ---
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantiteInitiale?: number;

  @IsOptional()
  @IsString()
  numeroLot?: string;

  @IsOptional()
  @IsString()
  datePeremption?: string;

  @IsOptional()
  @IsString()
  fournisseur?: string;
}

