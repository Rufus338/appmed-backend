import { IsString, IsNotEmpty, IsOptional, IsInt, IsDateString, IsNumber, Min } from 'class-validator';

export class CreateLotDto {
  @IsOptional()
  @IsString()
  numeroLot?: string;

  @IsNotEmpty()
  @IsInt()
  medicamentId!: number;

  @IsNotEmpty()
  @IsInt()
  depotId!: number;

  @IsNotEmpty()
  @IsInt()
  @Min(1)
  quantite!: number;

  @IsNotEmpty()
  @IsDateString()
  datePeremption!: string;

  @IsNotEmpty()
  @IsDateString()
  dateReception!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  prixAchatUnitaire?: number;

  @IsOptional()
  @IsString()
  fournisseur?: string;
}
