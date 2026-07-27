import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsEnum,
  IsBoolean,
  IsDateString,
  Min,
} from 'class-validator';
import { TypeTarif, CategorieTarif } from '../tarif.entity';

export class CreateTarifDto {
  @IsEnum(TypeTarif)
  type!: TypeTarif;

  @IsOptional()
  @IsEnum(CategorieTarif)
  categorie?: CategorieTarif;

  @IsOptional()
  @IsString()
  code?: string;

  @IsNotEmpty()
  @IsString()
  libelle!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  prixHT!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tauxTVA?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  dureeEstimee?: number;

  @IsOptional()
  @IsString()
  serviceConcerne?: string;

  @IsOptional()
  @IsDateString()
  dateDebut?: string;

  @IsOptional()
  @IsDateString()
  dateFin?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTarifDto {
  @IsOptional()
  @IsEnum(TypeTarif)
  type?: TypeTarif;

  @IsOptional()
  @IsEnum(CategorieTarif)
  categorie?: CategorieTarif;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  libelle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixHT?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tauxTVA?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  dureeEstimee?: number;

  @IsOptional()
  @IsString()
  serviceConcerne?: string;

  @IsOptional()
  @IsDateString()
  dateDebut?: string;

  @IsOptional()
  @IsDateString()
  dateFin?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
