import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsString,
  Min,
} from 'class-validator';

export class CreateCautionDto {
  @IsNotEmpty()
  @IsNumber()
  patientId!: number;

  @IsOptional()
  @IsNumber()
  hospitalizationId?: number;

  @IsDateString()
  dateCaution!: string;

  @IsNumber()
  @Min(1)
  montant!: number;

  @IsOptional()
  @IsString()
  motif?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RembourserCautionDto {
  @IsNumber()
  @Min(0)
  montant!: number;

  @IsOptional()
  @IsString()
  motif?: string;
}

export class DeduireCautionDto {
  @IsNumber()
  @Min(0)
  montant!: number;

  @IsOptional()
  @IsNumber()
  factureId?: number;

  @IsOptional()
  @IsString()
  description?: string;
}
