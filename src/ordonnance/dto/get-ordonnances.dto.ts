// src/ordonnance/dto/get-ordonnances.dto.ts
import { GetListDto } from '../../common/dto/get-list.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsBoolean, IsIn } from 'class-validator';

export class GetOrdonnancesDto extends GetListDto {
  @ApiPropertyOptional({
    example: true,
    description: 'Filtrer selon validation',
  })
  @IsOptional()
  @IsBoolean()
  validated?: boolean;

  @ApiPropertyOptional({
    example: 'pdf',
    enum: ['pdf', 'csv'],
    description: 'Format de l’export',
  })
  @IsOptional()
  @IsIn(['pdf', 'csv'])
  format?: 'pdf' | 'csv';
}
