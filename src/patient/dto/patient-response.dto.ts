import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { Gender, BloodType, PatientStatus } from '../patient.entity';

export class PatientResponseDto {
  @ApiProperty({ example: 1 })
  @Expose()
  id!: number;

  @ApiProperty({ example: 'Jean' })
  @Expose()
  firstName!: string;

  @ApiProperty({ example: 'Mutombo' })
  @Expose()
  lastName!: string;

  @ApiProperty({ example: '1990-01-31', description: 'Date de naissance' })
  @Expose()
  dateOfBirth!: string;

  @ApiProperty({
    example: Gender.MALE,
    enum: Gender,
    required: false,
    description: 'Genre',
  })
  @Expose()
  gender?: Gender;

  @ApiProperty({ example: '+243900000000', required: false })
  @Expose()
  phone?: string;

  @ApiProperty({ example: 'jean.mutombo@example.com', required: false })
  @Expose()
  email?: string;

  @ApiProperty({ example: 'Kinshasa', required: false })
  @Expose()
  address?: string;

  @ApiProperty({ example: 'Ingénieur', required: false })
  @Expose()
  profession?: string;

  @ApiProperty({
    example: BloodType.O_POSITIVE,
    enum: BloodType,
    required: false,
    description: 'Groupe sanguin',
  })
  @Expose()
  bloodType?: BloodType;

  @ApiProperty({
    example: PatientStatus.ACTIVE,
    enum: PatientStatus,
    description: 'Statut du patient',
  })
  @Expose()
  status!: PatientStatus;

  @ApiProperty({ example: 'HTA, diabète', required: false })
  @Expose()
  antecedentsMedicaux?: string;

  @ApiProperty({ example: 'Appendicectomie', required: false })
  @Expose()
  antecedentsChirurgicaux?: string;

  @ApiProperty({ example: 'Diabète chez la mère', required: false })
  @Expose()
  antecedentsFamiliaux?: string;

  @ApiProperty({ example: 'Pollen', required: false })
  @Expose()
  allergies?: string;

  // ✅ Contact d'urgence
  @ApiProperty({ example: 'Marie Mutombo', required: false })
  @Expose()
  emergencyContactName?: string;

  @ApiProperty({ example: '+243900000001', required: false })
  @Expose()
  emergencyContactPhone?: string;

  @ApiProperty({ example: 'Conjoint', required: false })
  @Expose()
  emergencyContactRelationship?: string;

  // ✅ Notes supplémentaires
  @ApiProperty({ example: 'Patient très coopératif', required: false })
  @Expose()
  notes?: string;

  @ApiProperty({ example: false })
  @Expose()
  isArchived!: boolean;

  @ApiProperty({ example: 5, description: 'ID de la structure/user' })
  @Expose()
  userId!: number;

  @ApiProperty({ example: '2024-05-20T10:34:00.000Z' })
  @Expose()
  createdAt!: string;

  @ApiProperty({ example: '2024-05-20T10:34:00.000Z' })
  @Expose()
  updatedAt!: string;
}
