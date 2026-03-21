import {
  IsEmail,
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsBoolean,
  Length,
  Matches,
  IsDateString,
  ValidateNested,
  IsObject,
  IsIP,
  IsUrl,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BreakGlassLevel } from '../../security/break-glass.service';

/**
 * 🔐 DTOs d'authentification sécurisés avec validation stricte
 *
 * RÈGLES DE VALIDATION:
 * - Email normalisé et validé
 * - Mot de passe fort obligatoire
 * - MFA validation stricte
 * - Client info sécurisé
 * - Justifications obligatoires
 * - UUIDs validés
 * - Sanitisation automatique
 */

/**
 * Informations client sécurisées
 */
export class ClientInfoDto {
  @ApiProperty({
    description: 'Adresse IP du client',
    example: '192.168.1.100',
  })
  @IsIP(undefined, { message: 'Adresse IP invalide' })
  ipAddress!: string;

  @ApiProperty({
    description: 'User-Agent du navigateur',
    example: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  })
  @IsString({ message: 'User-Agent requis' })
  @Length(10, 500, { message: 'User-Agent entre 10 et 500 caractères' })
  userAgent!: string;

  @ApiProperty({
    description: 'Empreinte unique du device',
    example: 'fp_abc123def456',
  })
  @IsString({ message: 'Device fingerprint requis' })
  @Length(10, 100, { message: 'Device fingerprint entre 10 et 100 caractères' })
  deviceFingerprint!: string;

  @ApiProperty({
    description: 'ID de session unique',
    example: 'sess_550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Session ID doit être un UUID valide' })
  sessionId!: string;
}

/**
 * Login étape 1
 */
export class LoginDto {
  @ApiProperty({
    description: 'Email unique global',
    example: 'dr.martin@chu-exemple.fr',
  })
  @IsEmail({}, { message: 'Email invalide' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  @Length(5, 255, { message: 'Email entre 5 et 255 caractères' })
  email!: string;

  @ApiProperty({
    description: 'Mot de passe (minimum 8 caractères, complexité requise)',
    example: 'MonMotDePasseSecurise123!',
  })
  @IsString({ message: 'Mot de passe requis' })
  @Length(8, 128, { message: 'Mot de passe entre 8 et 128 caractères' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/, {
    message:
      'Mot de passe doit contenir majuscules, minuscules, chiffres et caractères spéciaux',
  })
  password!: string;

  @ApiPropertyOptional({
    description: 'Code MFA (6 chiffres)',
    example: '123456',
  })
  @IsOptional()
  @IsString({ message: 'Code MFA doit être une chaîne' })
  @Matches(/^\d{6}$/, { message: 'Code MFA doit être 6 chiffres' })
  mfaCode?: string;

  @ApiProperty({
    description: 'Informations client pour token binding',
    type: ClientInfoDto,
  })
  @ValidateNested()
  @Type(() => ClientInfoDto)
  @IsObject({ message: 'Informations client requises' })
  clientInfo!: ClientInfoDto;
}

/**
 * Sélection de structure
 */
export class StructureSelectionDto {
  @ApiProperty({
    description: "Token temporaire d'authentification",
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString({ message: 'Token temporaire requis' })
  @Length(50, 1000, { message: 'Token temporaire invalide' })
  tempToken!: string;

  @ApiProperty({
    description: 'ID du membership à activer',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Membership ID doit être un UUID valide' })
  membershipId!: string;

  @ApiProperty({
    description: 'Informations client pour token binding',
    type: ClientInfoDto,
  })
  @ValidateNested()
  @Type(() => ClientInfoDto)
  clientInfo!: ClientInfoDto;
}

/**
 * Switch de structure
 */
export class StructureSwitchDto {
  @ApiProperty({
    description: 'ID du membership actuel',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Membership actuel ID invalide' })
  currentMembershipId!: string;

  @ApiProperty({
    description: 'ID du membership cible',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Membership cible ID invalide' })
  targetMembershipId!: string;

  @ApiPropertyOptional({
    description: 'Justification du changement (requis si switches fréquents)',
    example: "Garde d'urgence - patient critique en cardiologie",
  })
  @IsOptional()
  @IsString({ message: 'Justification doit être une chaîne' })
  @Length(10, 500, { message: 'Justification entre 10 et 500 caractères' })
  justification?: string;

  @ApiProperty({
    description: 'Informations client',
    type: ClientInfoDto,
  })
  @ValidateNested()
  @Type(() => ClientInfoDto)
  clientInfo!: ClientInfoDto;
}

/**
 * Refresh token
 */
export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token JWT',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString({ message: 'Refresh token requis' })
  @Length(50, 1000, { message: 'Refresh token invalide' })
  refreshToken!: string;

  @ApiProperty({
    description: 'Informations client pour validation',
    type: ClientInfoDto,
  })
  @ValidateNested()
  @Type(() => ClientInfoDto)
  clientInfo!: ClientInfoDto;
}

/**
 * Setup MFA
 */
export class SetupMFADto {
  @ApiProperty({
    description: 'Code MFA pour validation du setup',
    example: '123456',
  })
  @IsString({ message: 'Code MFA requis' })
  @Matches(/^\d{6}$/, { message: 'Code MFA doit être 6 chiffres' })
  mfaCode!: string;
}

/**
 * Reset password - initiation
 */
export class InitiatePasswordResetDto {
  @ApiProperty({
    description: 'Email pour reset password',
    example: 'dr.martin@chu-exemple.fr',
  })
  @IsEmail({}, { message: 'Email invalide' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  email!: string;
}

/**
 * Reset password - completion
 */
export class CompletePasswordResetDto {
  @ApiProperty({
    description: 'Token de reset reçu par email',
    example: 'reset_abc123def456ghi789',
  })
  @IsString({ message: 'Token de reset requis' })
  @Length(20, 100, { message: 'Token de reset invalide' })
  resetToken!: string;

  @ApiProperty({
    description: 'Nouveau mot de passe',
    example: 'NouveauMotDePasseSecurise456!',
  })
  @IsString({ message: 'Nouveau mot de passe requis' })
  @Length(8, 128, { message: 'Mot de passe entre 8 et 128 caractères' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/, {
    message:
      'Mot de passe doit contenir majuscules, minuscules, chiffres et caractères spéciaux',
  })
  newPassword!: string;
}

/**
 * Activation Break-Glass
 */
export class BreakGlassActivationDto {
  @ApiProperty({
    description: 'ID du membership pour break-glass',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ApiProperty({
    description: "Niveau d'accès break-glass",
    enum: BreakGlassLevel,
    example: BreakGlassLevel.EMERGENCY_READ,
  })
  @IsEnum(BreakGlassLevel, { message: 'Niveau break-glass invalide' })
  level!: BreakGlassLevel;

  @ApiProperty({
    description: "Justification détaillée de l'urgence (minimum 50 caractères)",
    example:
      "Patient en arrêt cardiaque - accès urgent aux antécédents médicaux pour traitement d'urgence",
  })
  @IsString({ message: 'Justification requise' })
  @Length(50, 1000, { message: 'Justification entre 50 et 1000 caractères' })
  @Matches(/\b(urgence|critique|vital|emergency|critical|urgent)\b/i, {
    message: "Justification doit contenir un mot-clé d'urgence",
  })
  justification!: string;

  @ApiPropertyOptional({
    description: 'ID du patient concerné (si applicable)',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Patient ID invalide' })
  patientId?: string;

  @ApiPropertyOptional({
    description: 'ID de la ressource concernée (si applicable)',
    example: '880e8400-e29b-41d4-a716-446655440003',
  })
  @IsOptional()
  @IsString({ message: 'Resource ID doit être une chaîne' })
  resourceId?: string;

  @ApiPropertyOptional({
    description:
      'ID du témoin pour double validation (requis pour niveaux critiques)',
    example: '990e8400-e29b-41d4-a716-446655440004',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Witness ID invalide' })
  witnessId?: string;

  @ApiProperty({
    description: 'Informations client',
    type: ClientInfoDto,
  })
  @ValidateNested()
  @Type(() => ClientInfoDto)
  clientInfo!: ClientInfoDto;
}

/**
 * Termination Break-Glass
 */
export class BreakGlassTerminationDto {
  @ApiProperty({
    description: 'ID de la session break-glass à terminer',
    example: 'bg_1640995200000_abc123def',
  })
  @IsString({ message: 'Session ID requis' })
  @Matches(/^bg_\d+_[a-z0-9]+$/, { message: 'Format session ID invalide' })
  sessionId!: string;

  @ApiPropertyOptional({
    description: 'Raison de la terminaison',
    example: 'Urgence résolue - patient stabilisé',
  })
  @IsOptional()
  @IsString({ message: 'Raison doit être une chaîne' })
  @Length(5, 200, { message: 'Raison entre 5 et 200 caractères' })
  reason?: string;
}

/**
 * Création Identity
 */
export class CreateIdentityDto {
  @ApiProperty({
    description: 'Nom complet de la personne',
    example: 'Dr. Jean Martin',
  })
  @IsString({ message: 'Nom complet requis' })
  @Length(2, 200, { message: 'Nom entre 2 et 200 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom contient des caractères invalides',
  })
  @Transform(({ value }) => value?.trim().replace(/\s+/g, ' '))
  fullName!: string;

  @ApiPropertyOptional({
    description: 'Numéro de téléphone',
    example: '+33123456789',
  })
  @IsOptional()
  @IsString({ message: 'Téléphone doit être une chaîne' })
  @Matches(/^\+?[1-9]\d{1,14}$/, { message: 'Format téléphone invalide' })
  phone?: string;

  @ApiProperty({
    description: 'Email unique global',
    example: 'dr.martin@chu-exemple.fr',
  })
  @IsEmail({}, { message: 'Email invalide' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  email!: string;

  @ApiProperty({
    description: 'Mot de passe initial',
    example: 'MotDePasseSecurise123!',
  })
  @IsString({ message: 'Mot de passe requis' })
  @Length(8, 128, { message: 'Mot de passe entre 8 et 128 caractères' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>])/, {
    message:
      'Mot de passe doit contenir majuscules, minuscules, chiffres et caractères spéciaux',
  })
  password!: string;
}

/**
 * Création Membership
 */
export class CreateMembershipDto {
  @ApiProperty({
    description: "ID de l'Identity",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId!: string;

  @ApiProperty({
    description: 'ID de la Structure',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId!: string;

  @ApiPropertyOptional({
    description: 'ID du département (optionnel)',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiProperty({
    description: 'Date de début du membership',
    example: '2024-01-15',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  startDate!: string;

  @ApiPropertyOptional({
    description: 'Date de fin du membership (optionnel)',
    example: '2025-01-15',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: string;
}

/**
 * Réponses d'authentification
 */
export class AuthResponseDto {
  @ApiProperty({ description: "Token d'accès JWT" })
  accessToken!: string;

  @ApiProperty({ description: 'Token de rafraîchissement' })
  refreshToken!: string;

  @ApiProperty({ description: 'Durée de validité en secondes' })
  expiresIn!: number;

  @ApiProperty({ description: 'Type de token' })
  tokenType: string = 'Bearer';
}

export class StructureOptionDto {
  @ApiProperty({ description: 'ID du membership' })
  membershipId!: string;

  @ApiProperty({ description: 'ID de la structure' })
  structureId!: string;

  @ApiProperty({ description: 'Nom de la structure' })
  structureName!: string;

  @ApiProperty({ description: 'Rôles dans cette structure' })
  roles!: string[];

  @ApiPropertyOptional({ description: 'ID du département' })
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Nom du département' })
  departmentName?: string;
}

export class LoginResponseDto {
  @ApiProperty({ description: 'Token temporaire pour sélection structure' })
  tempToken!: string;

  @ApiProperty({
    description: 'Structures disponibles',
    type: [StructureOptionDto],
  })
  availableStructures!: StructureOptionDto[];

  @ApiProperty({ description: 'Sélection de structure requise' })
  requiresStructureSelection!: boolean;

  @ApiPropertyOptional({ description: 'MFA requis' })
  mfaRequired?: boolean;

  @ApiPropertyOptional({ description: 'QR Code MFA (si setup)' })
  mfaQrCode?: string;
}
