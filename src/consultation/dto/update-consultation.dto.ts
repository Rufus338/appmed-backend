import { PartialType } from '@nestjs/mapped-types';
import { CreateConsultationDto } from './create-consultation.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateConsultationDto extends PartialType(CreateConsultationDto) {
  @ApiPropertyOptional({
    type: String,
    description: 'Hypothèses diagnostiques manuelles du médecin',
  })
  hypothesesDiagnostiquesManuelles?: string;

  @ApiPropertyOptional({
    type: String,
    description: 'Prise en charge manuelle décidée par le médecin',
  })
  priseEnChargeManuelle?: string;
}
