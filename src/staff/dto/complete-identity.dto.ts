import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsPhoneNumber,
  Length,
  Matches,
  IsArray,
  IsDateString,
  IsUrl,
  IsISO8601,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffProfession } from '../../auth/entities/identity.entity';

/**
 * 📝 CompleteIdentityDto - Formulaire complétion identité après acceptation invitation
 *
 * CONTEXTE:
 * - Utilisé UNIQUEMENT après accept-invitation
 * - Staff remplit ses propres données (pas l'admin!)
 * - Identity créée minimaliste → complétée ici
 * - RGPD compliant: staff contrôle ses données
 *
 * RÈGLES:
 * - prenom + nom: OBLIGATOIRES (separé format belge)
 * - postnom: OPTIONNEL (middle name)
 * - phone: OPTIONNEL
 * - profession: OPTIONNEL mais recommandé si médecin/infirmier
 * - specialities: OPTIONNEL
 * - photoUrl: OPTIONNEL (URL sécurisée uniquement)
 */
export class CompleteIdentityDto {
  @ApiProperty({
    description: 'Prénom du staff (format belge)',
    example: 'Jean',
    minLength: 1,
    maxLength: 100,
  })
  @IsNotEmpty({ message: 'Prénom requis' })
  @IsString({ message: 'Prénom doit être texte' })
  @Length(1, 100, { message: 'Prénom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Prénom: caractères valides uniquement (lettres, espaces, tirets)',
  })
  prenom!: string;

  @ApiProperty({
    description: 'Nom de famille (format belge)',
    example: 'Dupont',
    minLength: 1,
    maxLength: 100,
  })
  @IsNotEmpty({ message: 'Nom requis' })
  @IsString({ message: 'Nom doit être texte' })
  @Length(1, 100, { message: 'Nom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom: caractères valides uniquement (lettres, espaces, tirets)',
  })
  nom!: string;

  @ApiPropertyOptional({
    description: 'Postnom / Middle name (format belge, optionnel)',
    example: 'Paul',
    minLength: 1,
    maxLength: 100,
  })
  @IsOptional()
  @IsString({ message: 'Postnom doit être texte' })
  @Length(1, 100, { message: 'Postnom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]*$/, {
    message: 'Postnom: caractères valides uniquement',
  })
  postnom?: string;

  @ApiPropertyOptional({
    description: 'Numéro de téléphone personnel',
    example: '+243976543210',
    minLength: 10,
    maxLength: 20,
  })
  @IsOptional()
  @IsString({ message: 'Téléphone doit être texte' })
  @Length(10, 20, { message: 'Téléphone entre 10 et 20 caractères' })
  phone?: string;

  @ApiPropertyOptional({
    description: 'Date de naissance (ISO 8601)',
    example: '1985-06-15',
    format: 'date',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Date de naissance invalide (ISO 8601)' })
  dateOfBirth?: string;

  @ApiPropertyOptional({
    description: 'Profession de base du staff',
    example: 'MEDECIN',
    enum: Object.values(StaffProfession),
  })
  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  @ApiPropertyOptional({
    description: "Numéro d'ordre professionnel",
    example: 'ORD-12345',
  })
  @IsOptional()
  @IsString({ message: "Numéro d'ordre doit être texte" })
  @Length(1, 50, { message: "Numéro d'ordre trop long" })
  numeroOrdre?: string;

  @ApiPropertyOptional({
    description: "Année d'obtention du diplôme",
    example: 2010,
  })
  @IsOptional()
  @IsNumber({}, { message: "Année diplôme doit être un nombre" })
  @Min(1950, { message: 'Année diplôme >= 1950' })
  @Max(new Date().getFullYear(), { message: 'Année diplôme invalide' })
  diplomaYear?: number;

  @ApiPropertyOptional({
    description: 'Spécialités (array, ex: Cardiologie, Neurochirurgie)',
    example: ['Cardiologie', 'Chirurgie générale'],
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'Spécialités doivent être un tableau' })
  @IsString({ each: true, message: 'Chaque spécialité doit être texte' })
  specialities?: string[];

  @ApiPropertyOptional({
    description: 'URL sécurisée photo de profil',
    example: 'https://cdn.mediqora.com/profiles/jean-dupont.jpg',
    maxLength: 500,
  })
  @IsOptional()
  @IsString({ message: 'Photo URL doit être texte' })
  @IsUrl(
    { require_tld: true, require_protocol: true },
    { message: 'Photo URL doit être URL HTTPS valide' }
  )
  photoUrl?: string;

  // ✅ RGPD CONSENT (obligatoire)
  @ApiProperty({
    description: 'Acceptation traitement données personnelles',
    example: true,
  })
  @IsNotEmpty({ message: 'Acceptation RGPD requise' })
  acceptDataProcessing!: boolean;
}

/**
 * 📝 CompleteIdentityResponseDto - Réponse après complétion
 */
export class CompleteIdentityResponseDto {
  identityId?: string;
  email?: string;
  fullName?: string;
  verified?: boolean;
  verifiedAt?: Date;
  message?: string;
}
