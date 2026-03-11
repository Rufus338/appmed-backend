import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ValidateNested, ArrayMinSize, ArrayMaxSize } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateNurseObservationDto } from './create-nurse-observation.dto';

export class CreateNurseObservationBatchDto {
  @ApiProperty({
    description: 'Liste des observations à créer',
    type: [CreateNurseObservationDto],
    example: [
      {
        patientId: 1,
        parametre: 'TEMPERATURE',
        valeur: '36.8',
        unite: '°C',
        dateTime: '2024-01-15T10:30:00.000Z',
      },
      {
        patientId: 1,
        parametre: 'HEART_RATE',
        valeur: '72',
        unite: 'bpm',
        dateTime: '2024-01-15T10:30:00.000Z',
      },
    ],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins une observation est requise' })
  @ArrayMaxSize(20, { message: 'Maximum 20 observations peuvent être créées en lot' })
  @ValidateNested({ each: true })
  @Type(() => CreateNurseObservationDto)
  observations!: CreateNurseObservationDto[];
}

