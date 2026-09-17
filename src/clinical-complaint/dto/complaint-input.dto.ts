import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ComplaintNature } from '../enums/clinical-complaint.enums';

export class ComplaintInputDto {
  @ApiProperty({ description: 'Texte saisi par le praticien' })
  @IsString()
  @MaxLength(255)
  label!: string;

  @ApiPropertyOptional({ enum: ComplaintNature, default: ComplaintNature.PLAINTE })
  @IsOptional()
  @IsEnum(ComplaintNature)
  nature?: ComplaintNature;

  @ApiPropertyOptional({ description: 'Identifiant du catalogue des plaintes' })
  @IsOptional()
  @IsInt()
  @Min(1)
  dictionaryId?: number;
}
