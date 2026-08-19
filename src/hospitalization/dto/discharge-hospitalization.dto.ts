import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { DischargeType } from '../hospitalization.entity';

/**
 * DTO pour l'action de fin d'hospitalisation (sortie, décès, sortie forcée).
 * Le statut devient DISCHARGED et le compteur de jours est arrêté à la date de sortie.
 */
export class DischargeHospitalizationDto {
  @ApiProperty({
    enum: DischargeType,
    description: 'Type de sortie : NORMAL (sortie), DECEASED (décès), AGAINST_ADVICE (sortie forcée), TRANSFER (transfert)',
  })
  @IsEnum(DischargeType)
  dischargeType!: DischargeType;

  @ApiProperty({ required: false, description: 'Résumé / motif de la sortie' })
  @IsString()
  @IsOptional()
  summary?: string;

  @ApiProperty({
    required: false,
    type: Date,
    description: 'Date/heure réelle de fin. Par défaut : maintenant.',
  })
  @Type(() => Date)
  @IsDate()
  @IsOptional()
  dischargeDate?: Date;
}
