import { IsInt, IsNotEmpty, IsOptional, IsDateString, IsString, IsArray, ValidateNested, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class LigneTransfertDto {
  @IsNotEmpty()
  @IsInt()
  medicamentId!: number;

  @IsNotEmpty()
  @IsInt()
  @Min(1)
  quantite!: number;

  @IsOptional()
  @IsInt()
  lotMedicamentId?: number;
}

export class CreateTransfertDto {
  @IsNotEmpty()
  @IsInt()
  depotSourceId!: number;

  @IsNotEmpty()
  @IsInt()
  depotDestinationId!: number;

  @IsNotEmpty()
  @IsDateString()
  dateTransfert!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsNotEmpty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneTransfertDto)
  lignes!: LigneTransfertDto[];
}
