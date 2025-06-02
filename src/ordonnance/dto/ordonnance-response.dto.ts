import { ApiProperty } from '@nestjs/swagger';

export class OrdonnanceResponseDto {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  consultationId!: number;

  @ApiProperty({
    type: [Object],
    example: [
      {
        nom: 'Amoxicilline',
        forme: 'gélule',
        dose: '500 mg',
        frequence: '3 fois/jour',
        duree: '7 jours',
      },
    ],
  })
  medicaments!: {
    nom: string;
    forme: string;
    dose: string;
    frequence: string;
    duree: string;
  }[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
