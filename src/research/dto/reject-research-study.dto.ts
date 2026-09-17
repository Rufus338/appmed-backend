import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RejectResearchStudyDto {
  @ApiProperty({ description: 'Motif du refus (tracé et notifié)' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}
