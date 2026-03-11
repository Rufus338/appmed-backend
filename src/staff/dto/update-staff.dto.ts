// 📁 src/staff/dto/update-staff.dto.ts
import {
  IsOptional,
  IsString,
  IsEmail,
  IsEnum,
  IsNumber,
  IsUrl,
  ValidateIf,
  IsNotEmpty,
  IsInt,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { StaffRole } from '../staff.entity';

export class UpdateStaffDto {
  @ApiPropertyOptional({
    description: 'Nom de famille du membre du staff',
    example: 'Martin',
    minLength: 2,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  nom?: string;

  @ApiPropertyOptional({
    description: 'Prénom du membre du staff',
    example: 'Jean',
    minLength: 2,
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  prenom?: string;

  @ApiPropertyOptional({
    description: 'Adresse email du membre du staff (doit être unique)',
    example: 'jean.martin@hopital-central.com',
    format: 'email',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Nouveau mot de passe du membre du staff',
    example: 'NouveauMotDePasse2024!',
    minLength: 8,
  })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiPropertyOptional({
    description: 'Rôle du membre du staff dans la structure',
    enum: StaffRole,
    example: StaffRole.MEDECIN,
    enumName: 'StaffRole',
  })
  @IsOptional()
  @IsEnum(StaffRole, {
    message:
      "Le rôle doit être l'un des suivants: MEDECIN, SECRETAIRE, INFIRMIER, LABO, PHARMACIEN, ADMIN_LOCAL",
  })
  role?: StaffRole;

  @ApiPropertyOptional({
    description: 'Numéro de téléphone du membre du staff',
    example: '+243 123 456 789',
    maxLength: 30,
  })
  @IsOptional()
  @IsString()
  telephone?: string;

  @ApiPropertyOptional({
    description: 'Titre du poste occupé par le membre du staff',
    example: 'Médecin Généraliste',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  positionTitle?: string;

  @ApiPropertyOptional({
    description: 'Matricule unique du membre du staff dans la structure',
    example: 'MAT-2024-001',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  matricule?: string;

  @ApiPropertyOptional({
    description: 'ID du département auquel appartient le membre du staff',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @ApiPropertyOptional({
    description: 'URL de la photo de profil du membre du staff',
    example: 'https://example.com/photos/staff/jean-martin.jpg',
    maxLength: 255,
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  photoUrl?: string;

  @ApiPropertyOptional({
    description: 'Spécialité du membre du staff (pour les médecins)',
    example: 'Cardiologie',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  speciality?: string;

  @ApiPropertyOptional({
    description: 'Numéro d\'ordre professionnel (OBLIGATOIRE pour MEDECIN et INFIRMIER)',
    example: 'ORD-2024-12345',
    maxLength: 100,
  })
  @ValidateIf((o) => o.role === StaffRole.MEDECIN || o.role === StaffRole.INFIRMIER || o.role === StaffRole.PHARMACIEN)
  @IsNotEmpty({ message: 'Le numéro d\'ordre est obligatoire pour les médecins, infirmiers et pharmaciens' })
  @IsString()
  numeroOrdre?: string;

  @ApiPropertyOptional({
    description: 'ID de la structure (User) à laquelle associer le staff',
    example: 1,
  })
  @IsOptional()
  @IsNumber()
  userId?: number;
}
