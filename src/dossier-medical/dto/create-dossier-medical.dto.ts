import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsOptional,
  IsArray,
  ValidateNested,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MedicamentDto } from '../../ordonnance/dto/medicament.dto';

export class CreateDossierMedicalDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  patientId!: number;

  @ApiProperty({ example: 'Consultation', enum: ['Consultation', 'Examen'] })
  @IsIn(['Consultation', 'Examen'])
  typeSource!: string;

  @ApiProperty({ example: 'Consultation : Dr. Mutombo' })
  @IsString()
  source!: string;

  @ApiProperty()
  @IsString()
  resume!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  priseEnCharge?: string;

  @ApiProperty({ required: false, type: [MedicamentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedicamentDto)
  ordonnance?: MedicamentDto[];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  examensSignificatifs?: string[];
}
