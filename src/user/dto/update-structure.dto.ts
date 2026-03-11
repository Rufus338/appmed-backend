import {
  IsOptional,
  IsString,
  IsEnum,
  IsInt,
  IsEmail,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { LegalForm, StructureType } from '../user.entity';

/**
 * DTO pour la mise à jour des informations de structure
 * 🔒 Accessible uniquement par ADMIN_HOPITAL de la structure
 */
export class UpdateStructureDto {
  // ===== INFORMATIONS OBLIGATOIRES (optionnel en update) =====

  @ApiProperty({
    description: 'Nom légal de la structure',
    example: 'Hôpital Central de Kinshasa',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalName?: string;

  @ApiProperty({
    description: 'Numéro d\'enregistrement/autorisation',
    example: 'REG-HCK-2024-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationNumber?: string;

  @ApiProperty({
    description: 'Type de structure',
    enum: StructureType,
    example: StructureType.HOSPITAL,
    required: false,
  })
  @IsOptional()
  @IsEnum(StructureType)
  structureType?: StructureType;

  @ApiProperty({
    description: 'Forme juridique',
    enum: LegalForm,
    example: LegalForm.SARL,
    required: false,
  })
  @IsOptional()
  @IsEnum(LegalForm)
  legalForm?: LegalForm;

  @ApiProperty({
    description: 'Adresse complète de la structure',
    example: '123 Avenue de la Paix, Commune de Gombe, Kinshasa',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiProperty({
    description: 'Téléphone principal',
    example: '+243900000010',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  // ===== INFORMATIONS FACULTATIVES =====

  @ApiProperty({
    description: 'Nom court de la structure',
    example: 'Hôpital Central',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiProperty({
    description: 'Numéro de licence médicale',
    example: 'LIC-HCK-2024-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  licenseNumber?: string;

  @ApiProperty({
    description: 'Numéro d\'identification fiscale',
    example: 'TAX-HCK-123456789',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  taxId?: string;

  @ApiProperty({
    description: 'Numéro de fax',
    example: '+243900000011',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  fax?: string;

  @ApiProperty({
    description: 'Site web',
    example: 'https://www.hopital-central-kinshasa.com',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;

  @ApiProperty({
    description: 'Spécialités médicales',
    example: 'Cardiologie, Neurologie, Chirurgie générale',
    required: false,
  })
  @IsOptional()
  @IsString()
  specialties?: string;

  @ApiProperty({
    description: 'Services offerts',
    example: 'Consultations, Hospitalisation, Urgences 24h/24',
    required: false,
  })
  @IsOptional()
  @IsString()
  services?: string;

  @ApiProperty({
    description: 'Capacité d\'accueil (nombre de lits)',
    example: 150,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  capacity?: number;

  @ApiProperty({
    description: 'Équipements disponibles',
    example: 'Scanner, IRM, Échographe, Laboratoire complet',
    required: false,
  })
  @IsOptional()
  @IsString()
  equipment?: string;

  // ===== INFORMATIONS DU DIRECTEUR MÉDICAL =====

  @ApiProperty({
    description: 'Nom du directeur médical',
    example: 'Dr. Rufus Mutombo',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  directorName?: string;

  @ApiProperty({
    description: 'Téléphone du directeur',
    example: '+243900000011',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  directorPhone?: string;

  @ApiProperty({
    description: 'Email du directeur',
    example: 'rufus.mutombo@hopital-central.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  directorEmail?: string;

  // ===== CONTACT FACTURATION =====

  @ApiProperty({
    description: 'Nom du contact facturation',
    example: 'Jean Kalala',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  billingContactName?: string;

  @ApiProperty({
    description: 'Email du contact facturation',
    example: 'facturation@hopital-central.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  billingContactEmail?: string;

  @ApiProperty({
    description: 'Téléphone du contact facturation',
    example: '+243900000012',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  billingContactPhone?: string;

  @ApiProperty({
    description: 'URL ou chemin vers la photo de profil de la structure',
    example: '/uploads/profile-photos/hopital-central.jpg',
    required: false,
  })
  @IsOptional()
  @IsString()
  profilePhoto?: string;
}



