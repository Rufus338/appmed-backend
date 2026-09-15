import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProtocolItemDto } from './protocol-item.dto';

export class CreateTreatmentProtocolDto {
  @ApiProperty({ description: 'Nom du protocole (ex: Paludisme simple)' })
  @IsString()
  @MaxLength(255)
  nom!: string;

  @ApiPropertyOptional({ description: 'Code stable (ex: PALUDISME_SIMPLE)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  code?: string;

  @ApiPropertyOptional({ description: 'Indication / pathologie cible' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  indication?: string;

  @ApiPropertyOptional({ description: 'Catégorie du protocole' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  @ApiPropertyOptional({ description: 'Description détaillée' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Version', default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;

  @ApiProperty({ description: 'Médicaments du protocole', type: [ProtocolItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ProtocolItemDto)
  items!: ProtocolItemDto[];
}
