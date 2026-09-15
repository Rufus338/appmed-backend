import { IsInt, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ApplyProtocolDto {
  @ApiPropertyOptional({ description: 'Consultation cible (contexte)' })
  @IsOptional()
  @IsInt()
  consultationId?: number;

  @ApiPropertyOptional({ description: "Suivi d'hospitalisation cible (contexte)" })
  @IsOptional()
  @IsInt()
  hospitalizationFollowUpId?: number;

  @ApiPropertyOptional({ description: 'Hospitalisation cible (contexte)' })
  @IsOptional()
  @IsInt()
  hospitalizationId?: number;
}
