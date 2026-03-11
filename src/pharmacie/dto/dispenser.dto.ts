import {
  IsArray,
  ValidateNested,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';

export class LigneDispenserDto {
  @IsNotEmpty()
  @IsNumber()
  ligneDispensationId!: number;

  @IsNotEmpty()
  @IsNumber()
  quantiteDispensée!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class DispenserDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LigneDispenserDto)
  lignes!: LigneDispenserDto[];
}

