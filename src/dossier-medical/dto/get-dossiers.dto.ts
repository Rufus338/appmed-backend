// src/dossier-medical/dto/get-dossiers.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { GetListDto } from '../../common/dto/get-list.dto';
import { IsOptional, IsString, IsDateString } from 'class-validator';

export class GetDossiersDto extends GetListDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  declare search?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  declare startDate?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  declare endDate?: string;
}
