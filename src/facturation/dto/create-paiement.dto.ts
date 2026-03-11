import {
  IsNumber,
  IsNotEmpty,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ModePaiement } from '../paiement.entity';

export class CreatePaiementDto {
  @IsNotEmpty()
  @IsNumber()
  factureId!: number;

  @IsDateString()
  datePaiement!: string;

  @IsNumber()
  @Min(0.01)
  montant!: number;

  @IsEnum(ModePaiement)
  modePaiement!: ModePaiement;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

