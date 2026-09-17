import { IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MapDiagnosisDto {
  @ApiProperty({ description: 'Identifiant du référentiel diagnostique cible' })
  @IsInt()
  @Min(1)
  dictionaryId!: number;
}
