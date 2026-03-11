/**
 * 📁 src/staff/dto/update-identity.dto.ts
 * 🔐 Permission: User modifying their OWN identity (SELF ONLY)
 * 
 * ✅ Données modifiables par l'utilisateur:
 * - Nom complet / Prénom / Nom / Postnom
 * - Numéro de téléphone (phone)
 * - Photo (photoUrl)
 * - Profession (optionnel)
 * - Numéro d'ordre professionnel (numeroOrdre)
 * - Spécialité/Spécialités
 * 
 * ❌ Données NON modifiables:
 * - Email (seul le système d'auth peut changer)
 * - Rôles/Membership (gérés par les admins)
 */

import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  Length,
  Matches,
  IsUrl,
  IsArray,
  IsISO8601,
  IsInt,
  Min,
  Max,
} from 'class-validator';

export class UpdateIdentityDto {
  @ApiPropertyOptional({
    description: 'Nom complet de la personne',
    example: 'Jean Martin',
    minLength: 2,
    maxLength: 200,
  })
  @IsOptional()
  @IsString()
  @Length(2, 200)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom contient caractères invalides',
  })
  fullName?: string;

  @ApiPropertyOptional({
    description: 'Prénom (prenom) de la personne',
    example: 'Jean',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'.]+$/, {
    message: 'Prénom contient caractères invalides',
  })
  prenom?: string;

  @ApiPropertyOptional({
    description: 'Nom (nom) de la personne',
    example: 'Martin',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'.]+$/, {
    message: 'Nom contient caractères invalides',
  })
  nom?: string;

  @ApiPropertyOptional({
    description: 'Postnom (middle name) de la personne',
    example: 'Paul',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'.]*$/, {
    message: 'Postnom contient caractères invalides',
  })
  postnom?: string;

  @ApiPropertyOptional({
    description: 'Numéro de téléphone (local ou international)',
    example: '0903952250',
  })
  @IsOptional()
  @Matches(/^(\+?[0-9][0-9\s\-().]{6,20})$/, {
    message: 'Format téléphone invalide',
  })
  phone?: string;

  @ApiPropertyOptional({
    description: 'URL de la photo de profil',
    example: '/uploads/staff-photos/photo.jpg',
    format: 'url',
  })
  @IsOptional()
  @IsString()
  photoUrl?: string;

  @ApiPropertyOptional({
    description: 'Profession de base (MEDECIN, INFIRMIER, etc.)',
    example: 'MEDECIN',
  })
  @IsOptional()
  @IsString()
  profession?: string;

  @ApiPropertyOptional({
    description: 'Numéro d\'ordre professionnel (ex: licence de médecin)',
    example: 'MD-12345-2020',
  })
  @IsOptional()
  @IsString()
  numeroOrdre?: string;

  @ApiPropertyOptional({
    description: 'Date de naissance (ISO 8601)',
    example: '1985-06-15',
    format: 'date',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Date de naissance invalide (format: YYYY-MM-DD)' })
  dateOfBirth?: string;

  @ApiPropertyOptional({
    description: 'Année d\'obtention du diplôme',
    example: 2010,
    minimum: 1950,
  })
  @IsOptional()
  @IsInt({ message: 'Année diplôme doit être un entier' })
  @Min(1950, { message: 'Année diplôme doit être >= 1950' })
  @Max(new Date().getFullYear(), { message: 'Année diplôme ne peut pas être dans le futur' })
  diplomaYear?: number;

  @ApiPropertyOptional({
    description: 'Spécialité principale (compatibilité front existant)',
    example: 'Cardiologie',
  })
  @IsOptional()
  @IsString()
  speciality?: string;

  @ApiPropertyOptional({
    description: 'Liste des spécialités',
    example: ['Cardiologie', 'Médecine interne'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specialities?: string[];
}
