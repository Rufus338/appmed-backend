import { IsString, IsIn, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ExamenType, ExamenNature, ExamenStatus } from '../examens.entity';

export class UpdateExamenDto {
  @ApiProperty({ example: ExamenType.BIOLOGIE, enum: ExamenType, required: false })
  @IsOptional()
  @IsIn(Object.values(ExamenType))
  type?: ExamenType;

  @ApiProperty({ example: ExamenNature.CRP, enum: ExamenNature, required: false })
  @IsOptional()
  @IsIn(Object.values(ExamenNature))
  nature?: ExamenNature;

  @ApiProperty({
    example: 'Analyse sanguine de routine',
    required: false,
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'Résultat: CRP à 25mg/L',
    required: false,
  })
  @IsOptional()
  @IsString()
  resultats?: string;

  @ApiProperty({
    example: 'uploads/analyses/crp_26-04.pdf',
    required: false,
  })
  @IsOptional()
  @IsString()
  fichier?: string;

  @ApiProperty({
    example: 'Suspicion de méningite. IRM cérébrale demandée.',
    required: false,
  })
  @IsOptional()
  @IsString()
  diagnosticsConfirmes?: string;

  @ApiProperty({
    example: 'Réhydratation + Antibiotiques à large spectre',
    required: false,
  })
  @IsOptional()
  @IsString()
  priseEnCharge?: string;

  @ApiProperty({ enum: ExamenStatus, required: false })
  @IsOptional()
  @IsIn(Object.values(ExamenStatus))
  status?: ExamenStatus;
}
