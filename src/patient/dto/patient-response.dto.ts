import { ApiProperty } from '@nestjs/swagger';
import { Gender } from '../patient.entity';

export class PatientResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Jean' })
  firstName!: string;

  @ApiProperty({ example: 'Mutombo' })
  lastName!: string;

  @ApiProperty({ example: '1990-01-31', description: 'Date de naissance' })
  dateOfBirth!: string;

  @ApiProperty({
    example: Gender.MALE,
    enum: Gender,
    required: false,
    description: 'Genre',
  })
  gender?: Gender;

  @ApiProperty({ example: '+243900000000', required: false })
  phone?: string;

  @ApiProperty({ example: 'Kinshasa', required: false })
  address?: string;

  @ApiProperty({ example: 'Ingénieur', required: false })
  profession?: string;

  @ApiProperty({ example: 'HTA, diabète', required: false })
  antecedentsMedicaux?: string;

  @ApiProperty({ example: 'Appendicectomie', required: false })
  antecedentsChirurgicaux?: string;

  @ApiProperty({ example: 'Diabète chez la mère', required: false })
  antecedentsFamiliaux?: string;

  @ApiProperty({ example: 'Pollen', required: false })
  allergies?: string;

  @ApiProperty({ example: false })
  isArchived!: boolean;

  @ApiProperty({ example: 5, description: 'ID de la structure/user' })
  userId!: number;

  @ApiProperty({ example: '2024-05-20T10:34:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2024-05-20T10:34:00.000Z' })
  updatedAt!: string;
}
