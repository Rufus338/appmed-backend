import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { DiagnosisMappingStatus } from '../enums/clinical-diagnosis.enums';

export class ReviewQueueDto {
  @ApiPropertyOptional({
    enum: [DiagnosisMappingStatus.AUTO_FUZZY, DiagnosisMappingStatus.UNMAPPED],
    default: DiagnosisMappingStatus.UNMAPPED,
  })
  @IsOptional()
  @IsIn([DiagnosisMappingStatus.AUTO_FUZZY, DiagnosisMappingStatus.UNMAPPED])
  status?: DiagnosisMappingStatus;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
