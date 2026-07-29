import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsArray,
  ValidateNested,
  IsString,
  IsEnum,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TypeLigneFacture } from '../ligne-facture.entity';

export class LigneFactureDto {
  @IsEnum(TypeLigneFacture)
  type!: TypeLigneFacture;

  @IsNotEmpty()
  @IsString()
  description!: string;

  @IsOptional()
  @IsNumber()
  consultationId?: number;

  @IsOptional()
  @IsNumber()
  examenId?: number;

  @IsOptional()
  @IsNumber()
  acteChirurgicalId?: number;

  @IsOptional()
  @IsNumber()
  dispensationId?: number;

  @IsNumber()
  @Min(1)
  quantite!: number;

  @IsNumber()
  @Min(0)
  prixUnitaire!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tauxTVA?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateFactureDto {
  @IsOptional()
  @IsNumber()
  patientId?: number; // ✅ Optionnel pour les prestations externes

  @IsOptional()
  @IsString()
  nomClient?: string; // ✅ Nom du client pour prestation externe (sans patient enregistré)

  @IsDateString()
  dateFacture!: string;

  @IsOptional()
  @IsDateString()
  dateEcheance?: string;

  @IsOptional()
  @IsNumber()
  consultationId?: number;

  @IsOptional()
  @IsNumber()
  hospitalizationId?: number;

  @IsOptional()
  @IsNumber()
  acteChirurgicalId?: number;

  @IsOptional()
  @IsNumber()
  assuranceId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneFactureDto)
  lignes!: LigneFactureDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  conditionsPaiement?: string;

  @IsOptional()
  @IsString()
  currency?: string;
}

