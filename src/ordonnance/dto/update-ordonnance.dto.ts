import {
  IsOptional,
  IsString,
  IsArray,
  IsNumber,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { MedicamentDto } from './medicament.dto';

export class UpdateOrdonnanceDto {
  @ApiPropertyOptional({ 
    description: 'Liste des médicaments de l\'ordonnance',
    type: [MedicamentDto]
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedicamentDto)
  medicaments?: MedicamentDto[];

  @ApiPropertyOptional({ 
    description: 'Remarques sur l\'ordonnance',
    example: 'À prendre à jeun'
  })
  @IsOptional()
  @IsString()
  remarques?: string;

  @ApiPropertyOptional({ description: 'Protocole appliqué (préremplissage)' })
  @IsOptional()
  @IsNumber()
  protocolId?: number;

  @ApiPropertyOptional({ description: 'Version du protocole appliqué' })
  @IsOptional()
  @IsNumber()
  protocolVersion?: number;

  @ApiPropertyOptional({ description: 'Snapshot des valeurs appliquées' })
  @IsOptional()
  @IsObject()
  protocolSnapshot?: Record<string, any>;
}
