import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsBoolean,
  IsArray,
  Length,
  Matches,
  IsDateString,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
  IsUrl,
  IsIn,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffRole, RoleScope } from '../entities/membership-role.entity';
import { MembershipStatus } from '../entities/staff-membership.entity';
import {
  CredentialType,
  CredentialStatus,
} from '../../auth/entities/professional-credential.entity';
import { CareRole } from '../entities/care-team.entity';

/**
 * 🏥 DTOs Staff & Membership sécurisés avec validation stricte
 *
 * RÈGLES DE VALIDATION:
 * - Rôles strictement contrôlés
 * - Dates cohérentes
 * - Justifications obligatoires
 * - Hiérarchie respectée
 * - Audit trail complet
 */

/**
 * Création d'un membership
 */
export class CreateStaffMembershipDto {
  @ApiProperty({
    description: "ID de l'Identity à affecter",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId!: string;

  @ApiProperty({
    description: "ID de la Structure d'affectation",
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId!: string;

  @ApiPropertyOptional({
    description: 'ID du département principal (optionnel)',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiProperty({
    description: "Date de début d'affectation",
    example: '2024-01-15',
  })
  @IsDateString({}, { message: 'Date de début invalide (format ISO 8601)' })
  startDate!: string;

  @ApiPropertyOptional({
    description: "Date de fin d'affectation (optionnel)",
    example: '2025-01-15',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide (format ISO 8601)' })
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Titre du poste',
    example: 'Médecin Chef de Service Cardiologie',
  })
  @IsOptional()
  @IsString({ message: 'Titre du poste doit être une chaîne' })
  @Length(2, 200, { message: 'Titre entre 2 et 200 caractères' })
  @Transform(({ value }) => value?.trim())
  positionTitle?: string;

  @ApiPropertyOptional({
    description: 'Matricule spécifique à la structure',
    example: 'MAT-2024-001',
  })
  @IsOptional()
  @IsString({ message: 'Matricule doit être une chaîne' })
  @Length(3, 50, { message: 'Matricule entre 3 et 50 caractères' })
  @Matches(/^[A-Z0-9\-_]+$/, {
    message: 'Matricule format invalide (A-Z, 0-9, -, _)',
  })
  matricule?: string;

  @ApiPropertyOptional({
    description: 'Notes administratives',
    example: 'Affectation temporaire pour renfort COVID',
  })
  @IsOptional()
  @IsString({ message: 'Notes doivent être une chaîne' })
  @Length(0, 1000, { message: 'Notes maximum 1000 caractères' })
  notes?: string;

  @ApiProperty({
    description: "Justification de l'affectation (audit)",
    example: 'Recrutement suite à concours - arrêté du 15/01/2024',
  })
  @IsString({ message: 'Justification requise' })
  @Length(10, 500, { message: 'Justification entre 10 et 500 caractères' })
  justification!: string;
}

/**
 * Mise à jour d'un membership
 */
export class UpdateStaffMembershipDto {
  @ApiPropertyOptional({
    description: 'Nouveau statut du membership',
    enum: MembershipStatus,
  })
  @IsOptional()
  @IsEnum(MembershipStatus, { message: 'Statut membership invalide' })
  status?: MembershipStatus;

  @ApiPropertyOptional({
    description: 'Nouveau département',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiPropertyOptional({
    description: 'Nouvelle date de fin',
    example: '2025-12-31',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Nouveau titre du poste',
  })
  @IsOptional()
  @IsString({ message: 'Titre du poste doit être une chaîne' })
  @Length(2, 200, { message: 'Titre entre 2 et 200 caractères' })
  positionTitle?: string;

  @ApiPropertyOptional({
    description: 'Nouvelles notes',
  })
  @IsOptional()
  @IsString({ message: 'Notes doivent être une chaîne' })
  @Length(0, 1000, { message: 'Notes maximum 1000 caractères' })
  notes?: string;

  @ApiProperty({
    description: 'Justification de la modification (audit)',
    example: 'Promotion au grade de chef de service - décision du 01/02/2024',
  })
  @IsString({ message: 'Justification requise' })
  @Length(10, 500, { message: 'Justification entre 10 et 500 caractères' })
  justification!: string;
}

/**
 * Assignation de rôle à un membership
 */
export class AssignMembershipRoleDto {
  @ApiProperty({
    description: 'Rôle à assigner',
    enum: StaffRole,
    example: StaffRole.MEDECIN_CHEF_SERVICE,
  })
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role!: StaffRole;

  @ApiProperty({
    description: 'Portée du rôle',
    enum: RoleScope,
    example: RoleScope.DEPARTMENT,
  })
  @IsEnum(RoleScope, { message: 'Portée du rôle invalide' })
  scope!: RoleScope;

  @ApiPropertyOptional({
    description: 'ID du département (requis si scope = DEPARTMENT)',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiProperty({
    description: 'Date de début de validité du rôle',
    example: '2024-01-15',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  validFrom!: string;

  @ApiPropertyOptional({
    description: 'Date de fin de validité du rôle (optionnel)',
    example: '2024-12-31',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  validTo?: string;

  @ApiProperty({
    description: "Justification de l'assignation (audit)",
    example:
      'Nomination chef de service par le conseil médical - PV du 10/01/2024',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  justification!: string;
}

/**
 * Révocation de rôle
 */
export class RevokeMembershipRoleDto {
  @ApiProperty({
    description: 'ID du rôle à révoquer',
    example: '880e8400-e29b-41d4-a716-446655440003',
  })
  @IsUUID(4, { message: 'Role ID invalide' })
  roleId!: string;

  @ApiProperty({
    description: 'Date effective de révocation',
    example: '2024-03-01',
  })
  @IsDateString({}, { message: 'Date de révocation invalide' })
  revocationDate!: string;

  @ApiProperty({
    description: 'Justification de la révocation (audit)',
    example: 'Fin de mandat - élection nouveau chef de service',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  justification!: string;
}

/**
 * Création d'une credential professionnelle
 */
export class CreateProfessionalCredentialDto {
  @ApiProperty({
    description: 'Type de credential',
    enum: CredentialType,
    example: CredentialType.MEDICAL,
  })
  @IsEnum(CredentialType, { message: 'Type de credential invalide' })
  type!: CredentialType;

  @ApiProperty({
    description: 'Numéro de licence/diplôme',
    example: 'MD-2019-FR-75001',
  })
  @IsString({ message: 'Numéro de licence requis' })
  @Length(5, 100, { message: 'Numéro de licence entre 5 et 100 caractères' })
  @Matches(/^[A-Z0-9\-_]+$/, { message: 'Format numéro de licence invalide' })
  licenseNumber!: string;

  @ApiProperty({
    description: "Autorité d'émission",
    example: "Conseil National de l'Ordre des Médecins",
  })
  @IsString({ message: "Autorité d'émission requise" })
  @Length(5, 200, { message: 'Autorité entre 5 et 200 caractères' })
  issuingAuthority!: string;

  @ApiProperty({
    description: "Pays d'émission (code ISO)",
    example: 'FR',
  })
  @IsString({ message: 'Pays requis' })
  @Length(2, 3, { message: 'Code pays ISO (2-3 caractères)' })
  @Matches(/^[A-Z]{2,3}$/, { message: 'Format code pays invalide' })
  country!: string;

  @ApiPropertyOptional({
    description: "Région/État d'émission",
    example: 'Île-de-France',
  })
  @IsOptional()
  @IsString({ message: 'Région doit être une chaîne' })
  @Length(2, 100, { message: 'Région entre 2 et 100 caractères' })
  region?: string;

  @ApiProperty({
    description: 'Date de début de validité',
    example: '2019-07-15',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  validFrom!: string;

  @ApiPropertyOptional({
    description: 'Date de fin de validité (optionnel)',
    example: '2029-07-15',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  validTo?: string;

  @ApiPropertyOptional({
    description: 'URL du scan du diplôme/licence (chiffré)',
    example: 'https://secure-docs.mediqora.fr/credentials/abc123def456.pdf',
  })
  @IsOptional()
  @IsUrl({}, { message: 'URL attachment invalide' })
  @Matches(/^https:\/\//, { message: 'URL doit être HTTPS' })
  attachmentUrl?: string;
}

/**
 * Vérification d'une credential
 */
export class VerifyCredentialDto {
  @ApiProperty({
    description: 'ID de la credential à vérifier',
    example: '990e8400-e29b-41d4-a716-446655440004',
  })
  @IsUUID(4, { message: 'Credential ID invalide' })
  credentialId!: string;

  @ApiProperty({
    description: 'Statut de vérification',
    enum: CredentialStatus,
    example: CredentialStatus.ACTIVE,
  })
  @IsEnum(CredentialStatus, { message: 'Statut de vérification invalide' })
  status!: CredentialStatus;

  @ApiProperty({
    description: 'Notes de vérification (audit)',
    example: 'Vérification effectuée auprès du CNOM - licence valide et active',
  })
  @IsString({ message: 'Notes de vérification requises' })
  @Length(20, 1000, { message: 'Notes entre 20 et 1000 caractères' })
  verificationNotes!: string;
}

/**
 * Assignation à une équipe de soins
 */
export class AssignToCareTeamDto {
  @ApiProperty({
    description: 'ID du patient',
    example: 'aa0e8400-e29b-41d4-a716-446655440005',
  })
  @IsUUID(4, { message: 'Patient ID invalide' })
  patientId!: string;

  @ApiProperty({
    description: 'ID du membership à assigner',
    example: 'bb0e8400-e29b-41d4-a716-446655440006',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ApiProperty({
    description: "Rôle dans l'équipe de soins",
    enum: CareRole,
    example: CareRole.PRIMARY_PHYSICIAN,
  })
  @IsEnum(CareRole, { message: 'Rôle de soins invalide' })
  role!: CareRole;

  @ApiPropertyOptional({
    description: "Médecin principal de l'équipe",
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'isPrimary doit être un booléen' })
  isPrimary?: boolean;

  @ApiProperty({
    description: "Date de début d'assignation",
    example: '2024-01-15',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  startDate!: string;

  @ApiPropertyOptional({
    description: "Date de fin d'assignation (optionnel)",
    example: '2024-01-30',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: string;

  @ApiProperty({
    description: "Justification de l'assignation (audit médical)",
    example:
      'Patient admis en cardiologie - assignation médecin traitant principal',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  justification!: string;
}

/**
 * Recherche de staff
 */
export class SearchStaffDto {
  @ApiPropertyOptional({
    description: 'Nom à rechercher (partiel)',
    example: 'Martin',
  })
  @IsOptional()
  @IsString({ message: 'Nom doit être une chaîne' })
  @Length(2, 100, { message: 'Nom entre 2 et 100 caractères' })
  @Transform(({ value }) => value?.trim())
  name?: string;

  @ApiPropertyOptional({
    description: 'Email à rechercher (partiel)',
    example: 'martin@',
  })
  @IsOptional()
  @IsString({ message: 'Email doit être une chaîne' })
  @Length(3, 100, { message: 'Email entre 3 et 100 caractères' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  email?: string;

  @ApiPropertyOptional({
    description: 'Rôles à filtrer',
    enum: StaffRole,
    isArray: true,
    example: [StaffRole.MEDECIN_CHEF_SERVICE, StaffRole.MEDECIN_SIMPLE],
  })
  @IsOptional()
  @IsArray({ message: 'Rôles doit être un tableau' })
  @IsEnum(StaffRole, { each: true, message: 'Rôle invalide dans le tableau' })
  @ArrayMaxSize(10, { message: 'Maximum 10 rôles dans le filtre' })
  roles?: StaffRole[];

  @ApiPropertyOptional({
    description: 'ID du département à filtrer',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiPropertyOptional({
    description: 'Statut des memberships à filtrer',
    enum: MembershipStatus,
    isArray: true,
    example: [MembershipStatus.ACTIVE],
  })
  @IsOptional()
  @IsArray({ message: 'Statuts doit être un tableau' })
  @IsEnum(MembershipStatus, { each: true, message: 'Statut invalide' })
  statuses?: MembershipStatus[];

  @ApiPropertyOptional({
    description: 'Inclure les credentials dans les résultats',
    example: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'includeCredentials doit être un booléen' })
  includeCredentials?: boolean;

  @ApiPropertyOptional({
    description: 'Inclure les rôles dans les résultats',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'includeRoles doit être un booléen' })
  includeRoles?: boolean;

  @ApiPropertyOptional({
    description: 'Page (pagination)',
    example: 1,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    {
      message: 'Page doit être entre 1 et 20',
    },
  )
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Taille de page (pagination)',
    example: 20,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn([10, 20, 50, 100], { message: 'Taille de page: 10, 20, 50 ou 100' })
  limit?: number = 20;
}

/**
 * Réponses DTOs
 */
export class StaffMembershipResponseDto {
  @ApiProperty({ description: 'ID du membership' })
  id!: string;

  @ApiProperty({ description: "ID de l'identity" })
  identityId!: string;

  @ApiProperty({ description: 'Nom complet' })
  fullName!: string;

  @ApiProperty({ description: 'Email' })
  email!: string;

  @ApiProperty({ description: 'ID de la structure' })
  structureId!: string;

  @ApiProperty({ description: 'Nom de la structure' })
  structureName!: string;

  @ApiPropertyOptional({ description: 'ID du département' })
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Nom du département' })
  departmentName?: string;

  @ApiProperty({ description: 'Statut du membership' })
  status!: MembershipStatus;

  @ApiProperty({ description: 'Rôles actifs' })
  roles!: string[];

  @ApiProperty({ description: 'Date de début' })
  startDate!: string;

  @ApiPropertyOptional({ description: 'Date de fin' })
  endDate?: string;

  @ApiProperty({ description: 'Actif' })
  isActive!: boolean;
}

export class ProfessionalCredentialResponseDto {
  @ApiProperty({ description: 'ID de la credential' })
  id!: string;

  @ApiProperty({ description: 'Type de credential' })
  type!: CredentialType;

  @ApiProperty({ description: 'Numéro de licence' })
  licenseNumber!: string;

  @ApiProperty({ description: "Autorité d'émission" })
  issuingAuthority!: string;

  @ApiProperty({ description: 'Pays' })
  country!: string;

  @ApiPropertyOptional({ description: 'Région' })
  region?: string;

  @ApiProperty({ description: 'Vérifié' })
  verified!: boolean;

  @ApiProperty({ description: 'Statut' })
  status!: CredentialStatus;

  @ApiProperty({ description: 'Date de début de validité' })
  validFrom!: string;

  @ApiPropertyOptional({ description: 'Date de fin de validité' })
  validTo?: string;
}
