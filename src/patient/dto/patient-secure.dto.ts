import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsBoolean,
  IsArray,
  IsDateString,
  IsEmail,
  IsPhoneNumber,
  Length,
  Matches,
  ValidateNested,
  ArrayMaxSize,
  IsIn,
  IsObject,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DataClassification } from '../../security/dto/security.dto';

/**
 * 🏥 DTOs Patient sécurisés avec validation stricte et classification des données
 *
 * RÈGLES DE VALIDATION:
 * - Données sensibles protégées
 * - Justifications obligatoires pour accès
 * - Classification automatique
 * - Audit trail complet
 * - Conformité RGPD
 */

/**
 * Enums pour les patients
 */
export enum PatientGender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
  UNKNOWN = 'UNKNOWN',
}

export enum PatientStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  DECEASED = 'DECEASED',
  TRANSFERRED = 'TRANSFERRED',
  DISCHARGED = 'DISCHARGED',
}

export enum BloodType {
  A_POSITIVE = 'A+',
  A_NEGATIVE = 'A-',
  B_POSITIVE = 'B+',
  B_NEGATIVE = 'B-',
  AB_POSITIVE = 'AB+',
  AB_NEGATIVE = 'AB-',
  O_POSITIVE = 'O+',
  O_NEGATIVE = 'O-',
  UNKNOWN = 'UNKNOWN',
}

export enum PatientAccessReason {
  MEDICAL_CARE = 'MEDICAL_CARE',
  EMERGENCY = 'EMERGENCY',
  CONSULTATION = 'CONSULTATION',
  FOLLOW_UP = 'FOLLOW_UP',
  ADMINISTRATIVE = 'ADMINISTRATIVE',
  AUDIT = 'AUDIT',
  RESEARCH = 'RESEARCH',
}

/**
 * Création de patient
 */
export class CreatePatientDto {
  @ApiProperty({
    description: 'Nom de famille du patient',
    example: 'Dupont',
  })
  @IsString({ message: 'Nom de famille requis' })
  @Length(2, 100, { message: 'Nom entre 2 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom contient des caractères invalides',
  })
  @Transform(({ value }) => value?.trim().toUpperCase())
  lastName!: string;

  @ApiProperty({
    description: 'Prénom du patient',
    example: 'Jean',
  })
  @IsString({ message: 'Prénom requis' })
  @Length(2, 100, { message: 'Prénom entre 2 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Prénom contient des caractères invalides',
  })
  @Transform(({ value }) => value?.trim())
  firstName!: string;

  @ApiProperty({
    description: 'Date de naissance (ISO 8601)',
    example: '1980-05-15',
  })
  @IsDateString({}, { message: 'Date de naissance invalide (format ISO 8601)' })
  dateOfBirth!: string;

  @ApiProperty({
    description: 'Genre du patient',
    enum: PatientGender,
    example: PatientGender.MALE,
  })
  @IsEnum(PatientGender, { message: 'Genre invalide' })
  gender!: PatientGender;

  @ApiPropertyOptional({
    description: 'Numéro de sécurité sociale (France)',
    example: '1800515123456',
  })
  @IsOptional()
  @IsString({ message: 'Numéro sécurité sociale doit être une chaîne' })
  @Matches(/^[12][0-9]{12}[0-9]{2}$/, {
    message: 'Format numéro sécurité sociale invalide',
  })
  socialSecurityNumber?: string;

  @ApiPropertyOptional({
    description: 'Email du patient',
    example: 'jean.dupont@email.fr',
  })
  @IsOptional()
  @IsEmail({}, { message: 'Format email invalide' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  email?: string;

  @ApiPropertyOptional({
    description: 'Téléphone du patient',
    example: '+33123456789',
  })
  @IsOptional()
  @IsString({ message: 'Téléphone doit être une chaîne' })
  @Matches(/^\+?[1-9]\d{1,14}$/, { message: 'Format téléphone invalide' })
  phone?: string;

  @ApiPropertyOptional({
    description: 'Adresse complète',
    example: '123 Rue de la Paix, 75001 Paris, France',
  })
  @IsOptional()
  @IsString({ message: 'Adresse doit être une chaîne' })
  @Length(10, 500, { message: 'Adresse entre 10 et 500 caractères' })
  address?: string;

  @ApiPropertyOptional({
    description: 'Groupe sanguin',
    enum: BloodType,
    example: BloodType.A_POSITIVE,
  })
  @IsOptional()
  @IsEnum(BloodType, { message: 'Groupe sanguin invalide' })
  bloodType?: BloodType;

  @ApiPropertyOptional({
    description: 'Allergies connues',
    example: ['Pénicilline', 'Arachides'],
  })
  @IsOptional()
  @IsArray({ message: 'Allergies doit être un tableau' })
  @IsString({ each: true, message: 'Chaque allergie doit être une chaîne' })
  @ArrayMaxSize(20, { message: 'Maximum 20 allergies' })
  @Length(2, 100, {
    each: true,
    message: 'Chaque allergie entre 2 et 100 caractères',
  })
  allergies?: string[];

  @ApiPropertyOptional({
    description: 'Antécédents médicaux importants',
    example: ['Diabète type 2', 'Hypertension'],
  })
  @IsOptional()
  @IsArray({ message: 'Antécédents doit être un tableau' })
  @IsString({ each: true, message: 'Chaque antécédent doit être une chaîne' })
  @ArrayMaxSize(50, { message: 'Maximum 50 antécédents' })
  @Length(5, 200, {
    each: true,
    message: 'Chaque antécédent entre 5 et 200 caractères',
  })
  medicalHistory?: string[];

  @ApiPropertyOptional({
    description: "Contact d'urgence - nom",
    example: 'Marie Dupont',
  })
  @IsOptional()
  @IsString({ message: 'Contact urgence nom doit être une chaîne' })
  @Length(2, 100, { message: 'Contact urgence nom entre 2 et 100 caractères' })
  emergencyContactName?: string;

  @ApiPropertyOptional({
    description: "Contact d'urgence - téléphone",
    example: '+33987654321',
  })
  @IsOptional()
  @IsString({ message: 'Contact urgence téléphone doit être une chaîne' })
  @Matches(/^\+?[1-9]\d{1,14}$/, {
    message: 'Format téléphone contact urgence invalide',
  })
  emergencyContactPhone?: string;

  @ApiPropertyOptional({
    description: "Contact d'urgence - relation",
    example: 'Épouse',
  })
  @IsOptional()
  @IsString({ message: 'Relation contact urgence doit être une chaîne' })
  @Length(2, 50, {
    message: 'Relation contact urgence entre 2 et 50 caractères',
  })
  emergencyContactRelation?: string;

  @ApiProperty({
    description: 'Justification de création du dossier (audit)',
    example: 'Admission aux urgences - patient conscient et consentant',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  creationJustification!: string;
}

/**
 * Mise à jour de patient
 */
export class UpdatePatientDto {
  @ApiPropertyOptional({
    description: 'Nouveau statut du patient',
    enum: PatientStatus,
  })
  @IsOptional()
  @IsEnum(PatientStatus, { message: 'Statut patient invalide' })
  status?: PatientStatus;

  @ApiPropertyOptional({
    description: 'Nouvel email',
  })
  @IsOptional()
  @IsEmail({}, { message: 'Format email invalide' })
  @Transform(({ value }) => value?.toLowerCase().trim())
  email?: string;

  @ApiPropertyOptional({
    description: 'Nouveau téléphone',
  })
  @IsOptional()
  @IsString({ message: 'Téléphone doit être une chaîne' })
  @Matches(/^\+?[1-9]\d{1,14}$/, { message: 'Format téléphone invalide' })
  phone?: string;

  @ApiPropertyOptional({
    description: 'Nouvelle adresse',
  })
  @IsOptional()
  @IsString({ message: 'Adresse doit être une chaîne' })
  @Length(10, 500, { message: 'Adresse entre 10 et 500 caractères' })
  address?: string;

  @ApiPropertyOptional({
    description: 'Nouvelles allergies',
  })
  @IsOptional()
  @IsArray({ message: 'Allergies doit être un tableau' })
  @IsString({ each: true, message: 'Chaque allergie doit être une chaîne' })
  @ArrayMaxSize(20, { message: 'Maximum 20 allergies' })
  allergies?: string[];

  @ApiPropertyOptional({
    description: 'Nouveaux antécédents médicaux',
  })
  @IsOptional()
  @IsArray({ message: 'Antécédents doit être un tableau' })
  @IsString({ each: true, message: 'Chaque antécédent doit être une chaîne' })
  @ArrayMaxSize(50, { message: 'Maximum 50 antécédents' })
  medicalHistory?: string[];

  @ApiPropertyOptional({
    description: "Nouveau contact d'urgence - nom",
  })
  @IsOptional()
  @IsString({ message: 'Contact urgence nom doit être une chaîne' })
  @Length(2, 100, { message: 'Contact urgence nom entre 2 et 100 caractères' })
  emergencyContactName?: string;

  @ApiPropertyOptional({
    description: "Nouveau contact d'urgence - téléphone",
  })
  @IsOptional()
  @IsString({ message: 'Contact urgence téléphone doit être une chaîne' })
  @Matches(/^\+?[1-9]\d{1,14}$/, {
    message: 'Format téléphone contact urgence invalide',
  })
  emergencyContactPhone?: string;

  @ApiPropertyOptional({
    description: "Nouvelle relation contact d'urgence",
  })
  @IsOptional()
  @IsString({ message: 'Relation contact urgence doit être une chaîne' })
  @Length(2, 50, {
    message: 'Relation contact urgence entre 2 et 50 caractères',
  })
  emergencyContactRelation?: string;

  @ApiProperty({
    description: 'Justification de la modification (audit)',
    example:
      'Mise à jour coordonnées suite demande patient - consentement oral',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  updateJustification!: string;
}

/**
 * Accès aux données patient avec justification
 */
export class PatientAccessRequestDto {
  @ApiProperty({
    description: 'ID du patient',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Patient ID invalide' })
  patientId!: string;

  @ApiProperty({
    description: "Raison de l'accès",
    enum: PatientAccessReason,
    example: PatientAccessReason.MEDICAL_CARE,
  })
  @IsEnum(PatientAccessReason, { message: "Raison d'accès invalide" })
  accessReason!: PatientAccessReason;

  @ApiProperty({
    description: "Justification détaillée de l'accès (audit)",
    example:
      'Consultation de suivi post-opératoire - patient programmé ce jour',
  })
  @IsString({ message: 'Justification requise' })
  @Length(20, 500, { message: 'Justification entre 20 et 500 caractères' })
  justification!: string;

  @ApiPropertyOptional({
    description: 'Niveau de données demandé',
    enum: DataClassification,
    example: DataClassification.CONFIDENTIAL,
  })
  @IsOptional()
  @IsEnum(DataClassification, { message: 'Niveau de données invalide' })
  requestedDataLevel?: DataClassification;

  @ApiPropertyOptional({
    description: 'Champs spécifiques demandés',
    example: ['medicalHistory', 'allergies', 'currentMedications'],
  })
  @IsOptional()
  @IsArray({ message: 'Champs demandés doit être un tableau' })
  @IsString({ each: true, message: 'Chaque champ doit être une chaîne' })
  @ArrayMaxSize(20, { message: 'Maximum 20 champs demandés' })
  requestedFields?: string[];

  @ApiPropertyOptional({
    description: "Accès d'urgence (break-glass)",
    example: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'emergencyAccess doit être un booléen' })
  emergencyAccess?: boolean;

  @ApiPropertyOptional({
    description: "Durée d'accès demandée (minutes)",
    example: 60,
  })
  @IsOptional()
  @IsIn([15, 30, 60, 120, 240, 480], {
    message: "Durée d'accès: 15, 30, 60, 120, 240 ou 480 minutes",
  })
  accessDurationMinutes?: number;
}

/**
 * Recherche de patients
 */
export class SearchPatientDto {
  @ApiPropertyOptional({
    description: 'Nom de famille (partiel)',
    example: 'Dup',
  })
  @IsOptional()
  @IsString({ message: 'Nom doit être une chaîne' })
  @Length(2, 50, { message: 'Nom entre 2 et 50 caractères' })
  @Transform(({ value }) => value?.trim().toUpperCase())
  lastName?: string;

  @ApiPropertyOptional({
    description: 'Prénom (partiel)',
    example: 'Jea',
  })
  @IsOptional()
  @IsString({ message: 'Prénom doit être une chaîne' })
  @Length(2, 50, { message: 'Prénom entre 2 et 50 caractères' })
  @Transform(({ value }) => value?.trim())
  firstName?: string;

  @ApiPropertyOptional({
    description: 'Date de naissance exacte',
    example: '1980-05-15',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de naissance invalide' })
  dateOfBirth?: string;

  @ApiPropertyOptional({
    description: 'Numéro de sécurité sociale (partiel)',
    example: '1800515',
  })
  @IsOptional()
  @IsString({ message: 'Numéro sécurité sociale doit être une chaîne' })
  @Length(7, 15, {
    message: 'Numéro sécurité sociale entre 7 et 15 caractères',
  })
  @Matches(/^[0-9]+$/, {
    message: 'Numéro sécurité sociale contient uniquement des chiffres',
  })
  socialSecurityNumber?: string;

  @ApiPropertyOptional({
    description: 'Statuts à filtrer',
    enum: PatientStatus,
    isArray: true,
    example: [PatientStatus.ACTIVE],
  })
  @IsOptional()
  @IsArray({ message: 'Statuts doit être un tableau' })
  @IsEnum(PatientStatus, { each: true, message: 'Statut invalide' })
  statuses?: PatientStatus[];

  @ApiPropertyOptional({
    description: 'Genre à filtrer',
    enum: PatientGender,
    example: PatientGender.MALE,
  })
  @IsOptional()
  @IsEnum(PatientGender, { message: 'Genre invalide' })
  gender?: PatientGender;

  @ApiPropertyOptional({
    description: 'Âge minimum',
    example: 18,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn(Array.from({ length: 121 }, (_, i) => i), {
    message: 'Âge minimum entre 0 et 120 ans',
  })
  minAge?: number;

  @ApiPropertyOptional({
    description: 'Âge maximum',
    example: 65,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn(Array.from({ length: 121 }, (_, i) => i), {
    message: 'Âge maximum entre 0 et 120 ans',
  })
  maxAge?: number;

  @ApiPropertyOptional({
    description: 'ID du département (patients hospitalisés)',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department ID invalide' })
  departmentId?: string;

  @ApiProperty({
    description: 'Justification de la recherche (audit)',
    example: 'Recherche patient pour consultation programmée',
  })
  @IsString({ message: 'Justification requise' })
  @Length(10, 200, { message: 'Justification entre 10 et 200 caractères' })
  searchJustification!: string;

  @ApiPropertyOptional({
    description: 'Page (pagination)',
    example: 1,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], {
    message: 'Page doit être entre 1 et 10',
  })
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Taille de page (pagination)',
    example: 20,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn([10, 20, 50], { message: 'Taille de page: 10, 20 ou 50' })
  limit?: number = 20;
}

/**
 * Transfert de patient
 */
export class TransferPatientDto {
  @ApiProperty({
    description: 'ID du patient à transférer',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Patient ID invalide' })
  patientId!: string;

  @ApiProperty({
    description: 'ID de la structure de destination',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Structure destination ID invalide' })
  destinationStructureId!: string;

  @ApiPropertyOptional({
    description: 'ID du département de destination',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Department destination ID invalide' })
  destinationDepartmentId?: string;

  @ApiProperty({
    description: 'Justification médicale du transfert',
    example: 'Transfert en cardiologie pour intervention chirurgicale urgente',
  })
  @IsString({ message: 'Justification médicale requise' })
  @Length(50, 1000, { message: 'Justification entre 50 et 1000 caractères' })
  medicalJustification!: string;

  @ApiProperty({
    description: 'Date prévue du transfert',
    example: '2024-01-20T14:30:00Z',
  })
  @IsDateString({}, { message: 'Date de transfert invalide' })
  scheduledTransferDate!: string;

  @ApiPropertyOptional({
    description: "Niveau d'urgence (1-5, 5 = critique)",
    example: 3,
  })
  @IsOptional()
  @IsIn([1, 2, 3, 4, 5], { message: "Niveau d'urgence entre 1 et 5" })
  urgencyLevel?: number;

  @ApiPropertyOptional({
    description: 'Données médicales à transférer',
    example: {
      diagnosis: 'Infarctus du myocarde',
      vitals: { bp: '140/90', hr: 85 },
    },
  })
  @IsOptional()
  @IsObject({ message: 'Données médicales doivent être un objet JSON' })
  medicalData?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'Instructions spéciales pour le transfert',
    example: 'Patient sous anticoagulants - surveillance INR requise',
  })
  @IsOptional()
  @IsString({ message: 'Instructions doivent être une chaîne' })
  @Length(10, 500, { message: 'Instructions entre 10 et 500 caractères' })
  specialInstructions?: string;
}

/**
 * Réponses DTOs
 */
export class PatientResponseDto {
  @ApiProperty({ description: 'ID du patient' })
  id!: string;

  @ApiProperty({ description: 'Nom de famille' })
  lastName!: string;

  @ApiProperty({ description: 'Prénom' })
  firstName!: string;

  @ApiProperty({ description: 'Date de naissance' })
  dateOfBirth!: string;

  @ApiProperty({ description: 'Âge calculé' })
  age!: number;

  @ApiProperty({ description: 'Genre' })
  gender!: PatientGender;

  @ApiProperty({ description: 'Statut' })
  status!: PatientStatus;

  @ApiPropertyOptional({ description: 'Email' })
  email?: string;

  @ApiPropertyOptional({ description: 'Téléphone' })
  phone?: string;

  @ApiProperty({ description: 'Date de création' })
  createdAt!: string;

  @ApiProperty({ description: 'Dernière mise à jour' })
  updatedAt!: string;

  @ApiProperty({ description: 'Classification des données' })
  dataClassification!: DataClassification;
}

export class PatientDetailResponseDto extends PatientResponseDto {
  @ApiPropertyOptional({ description: 'Numéro de sécurité sociale (masqué)' })
  socialSecurityNumberMasked?: string;

  @ApiPropertyOptional({ description: 'Adresse' })
  address?: string;

  @ApiPropertyOptional({ description: 'Groupe sanguin' })
  bloodType?: BloodType;

  @ApiPropertyOptional({ description: 'Allergies' })
  allergies?: string[];

  @ApiPropertyOptional({ description: 'Antécédents médicaux' })
  medicalHistory?: string[];

  @ApiPropertyOptional({ description: "Contact d'urgence" })
  emergencyContact?: {
    name?: string;
    phone?: string;
    relation?: string;
  };

  @ApiProperty({ description: 'Dernière consultation' })
  lastConsultationDate?: string;

  @ApiProperty({ description: 'Médecin traitant actuel' })
  currentPhysician?: {
    id: string;
    name: string;
    department: string;
  };
}

export class PatientAccessResponseDto {
  @ApiProperty({ description: 'Accès accordé' })
  accessGranted!: boolean;

  @ApiPropertyOptional({ description: 'Raison du refus' })
  denialReason?: string;

  @ApiPropertyOptional({ description: 'Données patient (si accès accordé)' })
  patientData?: PatientDetailResponseDto;

  @ApiProperty({ description: 'Niveau de données accordé' })
  grantedDataLevel!: DataClassification;

  @ApiProperty({ description: 'Champs accessibles' })
  accessibleFields!: string[];

  @ApiProperty({ description: "Expiration de l'accès" })
  accessExpiresAt!: string;

  @ApiProperty({ description: "ID de session d'accès (audit)" })
  accessSessionId!: string;
}
