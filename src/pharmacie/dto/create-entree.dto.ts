import {
  IsEnum,
  IsDateString,
  IsOptional,
  IsString,
  IsIn,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TypeEntree } from '../entree-stock.entity';

export class LigneEntreeDto {
  @IsNumber()
  medicamentId!: number;

  @IsNumber()
  @Min(1)
  quantite!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixUnitaire?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixVente?: number;

  @IsOptional()
  @IsString()
  lot?: string;

  @IsOptional()
  @IsDateString()
  datePeremption?: string;

  @IsOptional()
  @IsString()
  emplacement?: string;
}

export class CreateEntreeDto {
  @IsEnum(TypeEntree)
  type!: TypeEntree;

  @IsDateString()
  dateEntree!: string;

  @IsOptional()
  @IsString()
  fournisseur?: string;

  @IsOptional()
  @IsString()
  numeroFacture?: string;

  @IsOptional()
  @IsString()
  numeroBonReception?: string;

  @IsOptional()
  @IsString()
  @IsIn(['FC', 'FCFA', 'USD', 'EUR', 'CDF'])
  currency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneEntreeDto)
  lignes!: LigneEntreeDto[];

  @IsOptional()
  @IsString()
  notes?: string;
}

