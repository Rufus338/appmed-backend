import { IsOptional, IsString, IsArray, ValidateNested } from 'class-validator';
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
}
