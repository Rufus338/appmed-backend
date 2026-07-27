import { IsNumber, IsNotEmpty, IsOptional, IsDateString, IsArray, ValidateNested, IsString, IsEnum, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { TypeLigneDevis } from '../devis.entity';

export class LigneDevisDto {
  @IsEnum(TypeLigneDevis)
  type!: TypeLigneDevis;

  @IsOptional() @IsString()
  code?: string;

  @IsNotEmpty() @IsString()
  libelle!: string;

  @IsOptional() @IsString()
  description?: string;

  @IsNumber() @Min(1)
  quantite!: number;

  @IsNumber() @Min(0)
  prixUnitaire!: number;

  @IsOptional() @IsNumber() @Min(0)
  tauxTVA?: number;

  @IsOptional() @IsNumber() @Min(0)
  dureeEstimee?: number;
}

export class CreateDevisDto {
  @IsOptional() @IsNumber()
  patientId?: number;

  @IsDateString()
  dateDevis!: string;

  @IsOptional() @IsDateString()
  dateValidite?: string;

  @IsOptional() @IsString()
  notes?: string;

  @IsOptional() @IsString()
  conditions?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneDevisDto)
  lignes!: LigneDevisDto[];
}

export class UpdateDevisDto {
  @IsOptional() @IsNumber()
  patientId?: number;
  @IsOptional() @IsDateString()
  dateDevis?: string;
  @IsOptional() @IsDateString()
  dateValidite?: string;
  @IsOptional() @IsString()
  notes?: string;
  @IsOptional() @IsString()
  conditions?: string;
  @IsOptional() @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneDevisDto)
  lignes?: LigneDevisDto[];
}

export class ValiderDevisDto {
  @IsOptional() @IsNumber() @Min(0)
  montantRemise?: number;
  @IsOptional() @IsString()
  notes?: string;
}
