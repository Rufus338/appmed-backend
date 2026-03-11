// 📁 src/staff/dto/staff-response.dto.ts
import { Expose, Exclude } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffRole } from '../staff.entity';

export class StaffResponseDto {
  // ✅ UUID public pour masquer l'ID numérique
  @ApiProperty({
    description: 'Identifiant public unique (UUID)',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @Expose()
  publicId!: string;
  
  // ✅ ID numérique - EXPOSÉ pour les besoins internes de l'application (schedule, etc.)
  @ApiProperty({
    description: 'Identifiant numérique unique du membre du staff',
    example: 1,
  })
  @Expose()
  id!: number;

  @ApiProperty({
    description: 'Nom de famille du membre du staff',
    example: 'Martin',
  })
  @Expose()
  nom!: string;

  @ApiPropertyOptional({
    description: 'Prénom du membre du staff',
    example: 'Jean',
  })
  @Expose()
  prenom?: string;

  @ApiProperty({
    description: 'Adresse email du membre du staff',
    example: 'jean.martin@hopital-central.com',
  })
  @Expose()
  email!: string;

  @ApiProperty({
    description: 'Rôle du membre du staff dans la structure',
    enum: StaffRole,
    example: StaffRole.MEDECIN,
  })
  @Expose()
  role!: StaffRole;

  @ApiProperty({
    description: 'Numéro de téléphone du membre du staff',
    example: '+243 123 456 789',
  })
  @Expose()
  telephone!: string;

  @ApiProperty({
    description: 'Titre du poste occupé par le membre du staff',
    example: 'Médecin Généraliste',
  })
  @Expose()
  positionTitle!: string;

  @ApiProperty({
    description: 'Matricule unique du membre du staff dans la structure',
    example: 'MAT-2024-001',
  })
  @Expose()
  matricule!: string;

  @ApiPropertyOptional({
    description: 'ID du département auquel appartient le membre du staff',
    example: 1,
  })
  @Expose()
  departmentId?: number;

  @ApiPropertyOptional({
    description: 'URL de la photo de profil du membre du staff',
    example: 'https://example.com/photos/staff/jean-martin.jpg',
  })
  @Expose()
  photoUrl?: string;

  @ApiPropertyOptional({
    description: 'Spécialité du membre du staff',
    example: 'Cardiologie',
  })
  @Expose()
  speciality?: string;

  @ApiPropertyOptional({
    description: 'Numéro d\'ordre professionnel',
    example: 'ORD-2024-12345',
  })
  @Expose()
  numeroOrdre?: string;

  @ApiProperty({
    description: 'Date de création du compte',
    example: '2024-01-15T10:30:00.000Z',
  })
  @Expose()
  createdAt!: Date;

  @ApiProperty({
    description: 'Date de dernière mise à jour',
    example: '2024-01-15T10:30:00.000Z',
  })
  @Expose()
  updatedAt!: Date;
}
