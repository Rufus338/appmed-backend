import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEnum, IsBoolean, IsDateString, Min } from 'class-validator';
import { TypeAssurance } from '../assurance.entity';

export class CreateAssuranceDto {
  @IsEnum(TypeAssurance)
  type!: TypeAssurance;

  @IsNotEmpty() @IsString()
  nom!: string;

  @IsOptional() @IsString()
  code?: string;

  @IsOptional() @IsString()
  numeroContrat?: string;

  @IsNumber() @Min(0)
  tauxPriseEnCharge!: number;

  @IsOptional() @IsNumber() @Min(0)
  plafondAnnuel?: number;

  @IsOptional() @IsNumber() @Min(0)
  plafondParActe?: number;

  @IsOptional() @IsNumber() @Min(0)
  franchise?: number;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsDateString()
  dateDebut?: string;

  @IsOptional() @IsDateString()
  dateFin?: string;

  @IsOptional() @IsString()
  notes?: string;
}

export class UpdateAssuranceDto {
  @IsOptional() @IsEnum(TypeAssurance)
  type?: TypeAssurance;

  @IsOptional() @IsString()
  nom?: string;

  @IsOptional() @IsString()
  code?: string;

  @IsOptional() @IsString()
  numeroContrat?: string;

  @IsOptional() @IsNumber() @Min(0)
  tauxPriseEnCharge?: number;

  @IsOptional() @IsNumber() @Min(0)
  plafondAnnuel?: number;

  @IsOptional() @IsNumber() @Min(0)
  plafondParActe?: number;

  @IsOptional() @IsNumber() @Min(0)
  franchise?: number;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsDateString()
  dateDebut?: string;

  @IsOptional() @IsDateString()
  dateFin?: string;

  @IsOptional() @IsString()
  notes?: string;
}
