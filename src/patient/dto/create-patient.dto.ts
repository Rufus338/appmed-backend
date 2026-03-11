// src/patient/dto/create-patient.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsString,
  IsDateString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  Matches,
  MaxLength,
} from 'class-validator';
import { Gender, BloodType, PatientStatus } from '../patient.entity';

export class CreatePatientDto {
  @ApiProperty({ example: 'Jean', description: 'Prénom du patient' })
  @IsNotEmpty({ message: 'Le prénom est obligatoire' })
  @IsString({ message: 'Le prénom doit être une chaîne de caractères' })
  @MaxLength(100, { message: 'Le prénom ne peut pas dépasser 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s'-]+$/, { 
    message: 'Le prénom ne peut contenir que des lettres, espaces, tirets et apostrophes' 
  })
  @Transform(({ value }: { value: string }) => value?.trim())
  firstName!: string;

  @ApiProperty({ example: 'Mutombo', description: 'Nom de famille du patient' })
  @IsNotEmpty({ message: 'Le nom est obligatoire' })
  @IsString({ message: 'Le nom doit être une chaîne de caractères' })
  @MaxLength(100, { message: 'Le nom ne peut pas dépasser 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s'-]+$/, { 
    message: 'Le nom ne peut contenir que des lettres, espaces, tirets et apostrophes' 
  })
  @Transform(({ value }: { value: string }) => value?.trim())
  lastName!: string;

  @ApiProperty({
    example: '1990-01-31',
    description: 'Date de naissance (YYYY-MM-DD)',
  })
  @IsNotEmpty()
  @IsDateString()
  dateOfBirth!: string;

  @ApiProperty({
    example: Gender.MALE,
    enum: Gender,
    description: 'Sexe du patient (M, F, O)',
  })
  @IsNotEmpty()
  @IsEnum(Gender)
  gender!: Gender;

  @ApiProperty({
    example: '+243900000000',
    description: 'Téléphone du patient (format international ou local)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message:
      'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  phone?: string;

  @ApiProperty({
    example: 'jean.mutombo@example.com',
    description: 'Email du patient',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, {
    message: 'Format email invalide',
  })
  email?: string;

  @ApiProperty({
    example: 'Kinshasa',
    description: 'Adresse du patient',
    required: false,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({
    example: 'Pollen',
    description: 'Allergies connues',
    required: false,
  })
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiProperty({
    example: 'Ingénieur',
    description: 'Profession du patient',
    required: false,
  })
  @IsOptional()
  @IsString()
  profession?: string;

  @ApiProperty({
    example: BloodType.O_POSITIVE,
    enum: BloodType,
    description: 'Groupe sanguin du patient',
    required: false,
  })
  @IsOptional()
  @IsEnum(BloodType)
  bloodType?: BloodType;

  @ApiProperty({
    example: PatientStatus.ACTIVE,
    enum: PatientStatus,
    description: 'Statut du patient',
    required: false,
  })
  @IsOptional()
  @IsEnum(PatientStatus)
  status?: PatientStatus;

  @ApiProperty({
    example: 'HTA, diabète',
    description: 'Antécédents médicaux',
    required: false,
  })
  @IsOptional()
  @IsString()
  antecedentsMedicaux?: string;

  @ApiProperty({
    example: 'Appendicectomie',
    description: 'Antécédents chirurgicaux',
    required: false,
  })
  @IsOptional()
  @IsString()
  antecedentsChirurgicaux?: string;

  @ApiProperty({
    example: 'Diabète chez la mère',
    description: 'Antécédents familiaux',
    required: false,
  })
  @IsOptional()
  @IsString()
  antecedentsFamiliaux?: string;

  // ✅ Contact d'urgence
  @ApiProperty({
    example: 'Marie Mutombo',
    description: 'Nom du contact d\'urgence',
    required: false,
  })
  @IsOptional()
  @IsString()
  emergencyContactName?: string;

  @ApiProperty({
    example: '+243900000001',
    description: 'Téléphone du contact d\'urgence',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message: 'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  emergencyContactPhone?: string;

  @ApiProperty({
    example: 'Conjoint',
    description: 'Relation avec le contact d\'urgence',
    required: false,
  })
  @IsOptional()
  @IsString()
  emergencyContactRelationship?: string;

  // ✅ Notes supplémentaires
  @ApiProperty({
    example: 'Patient très coopératif, préfère les rendez-vous matinaux',
    description: 'Notes supplémentaires sur le patient',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
