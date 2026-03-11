import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsBoolean,
  IsArray,
  IsObject,
  IsNumber,
  Length,
  Matches,
  IsDateString,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
  Min,
  Max,
  IsIn,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 🔒 DTOs Sécurité avancée avec validation stricte
 *
 * RÈGLES DE VALIDATION:
 * - Justifications obligatoires pour actions sensibles
 * - Niveaux de sécurité stricts
 * - Audit trail complet
 * - Validation des contextes
 * - Contrôles d'intégrité
 */

/**
 * Enums pour la sécurité
 */
export enum DataClassification {
  PUBLIC = 'PUBLIC',
  INTERNAL = 'INTERNAL',
  CONFIDENTIAL = 'CONFIDENTIAL',
  HIGHLY_CONFIDENTIAL = 'HIGHLY_CONFIDENTIAL',
  TOP_SECRET = 'TOP_SECRET',
}

export enum PermissionAction {
  GRANT = 'GRANT',
  REVOKE = 'REVOKE',
  RESTRICT = 'RESTRICT',
}

export enum AuditLevel {
  NONE = 'NONE',
  STANDARD = 'STANDARD',
  SENSITIVE = 'SENSITIVE',
  CRITICAL = 'CRITICAL',
}

export enum SecurityEventType {
  LOGIN_SUCCESS = 'LOGIN_SUCCESS',
  LOGIN_FAILED = 'LOGIN_FAILED',
  LOGOUT = 'LOGOUT',
  TOKEN_VIOLATION = 'TOKEN_VIOLATION',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  STRUCTURE_SWITCH = 'STRUCTURE_SWITCH',
  BREAK_GLASS_ACTIVATED = 'BREAK_GLASS_ACTIVATED',
  BREAK_GLASS_TERMINATED = 'BREAK_GLASS_TERMINATED',
  MFA_REQUIRED = 'MFA_REQUIRED',
  MFA_SUCCESS = 'MFA_SUCCESS',
  MFA_FAILED = 'MFA_FAILED',
  ANOMALY_DETECTED = 'ANOMALY_DETECTED',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  DATA_ACCESS_DENIED = 'DATA_ACCESS_DENIED',
  ABAC_DENIED = 'ABAC_DENIED',
}

export enum BreakGlassLevel {
  EMERGENCY_READ = 'EMERGENCY_READ',
  EMERGENCY_WRITE = 'EMERGENCY_WRITE',
  CRITICAL_ACCESS = 'CRITICAL_ACCESS',
  SYSTEM_OVERRIDE = 'SYSTEM_OVERRIDE',
}

/**
 * Override de permission (restriction uniquement)
 */
export class CreatePermissionOverrideDto {
  @ApiProperty({
    description: 'ID de la structure',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId!: string;

  @ApiProperty({
    description: 'ID du membership concerné',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ApiProperty({
    description: 'Permission à modifier',
    example: 'PATIENT_READ_SENSITIVE',
  })
  @IsString({ message: 'Permission requise' })
  @Length(5, 100, { message: 'Permission entre 5 et 100 caractères' })
  @Matches(/^[A-Z_]+$/, { message: 'Format permission invalide (A-Z, _)' })
  permission!: string;

  @ApiProperty({
    description: 'Action (REVOKE ou RESTRICT uniquement)',
    enum: PermissionAction,
    example: PermissionAction.REVOKE,
  })
  @IsEnum(PermissionAction, { message: 'Action invalide' })
  @IsIn([PermissionAction.REVOKE, PermissionAction.RESTRICT], {
    message: 'Seules les actions REVOKE et RESTRICT sont autorisées',
  })
  action!: PermissionAction;

  @ApiProperty({
    description: 'Justification détaillée (audit obligatoire)',
    example:
      'Restriction temporaire suite à incident sécurité - décision RSSI du 15/01/2024',
  })
  @IsString({ message: 'Justification requise' })
  @Length(50, 1000, { message: 'Justification entre 50 et 1000 caractères' })
  justification!: string;

  @ApiPropertyOptional({
    description: "Date d'expiration de l'override (optionnel)",
    example: '2024-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsDateString({}, { message: "Date d'expiration invalide" })
  expiresAt?: string;

  @ApiPropertyOptional({
    description: 'Conditions spécifiques (JSON)',
    example: {
      departmentId: '770e8400-e29b-41d4-a716-446655440002',
      timeRestriction: '08:00-18:00',
    },
  })
  @IsOptional()
  @IsObject({ message: 'Conditions doivent être un objet JSON' })
  conditions?: Record<string, any>;
}

/**
 * Décision d'accès
 */
export class AccessDecisionRequestDto {
  @ApiProperty({
    description: "ID de l'identity demandeur",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId!: string;

  @ApiProperty({
    description: 'ID du membership actif',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ApiProperty({
    description: 'Action demandée',
    example: 'PATIENT_READ_SENSITIVE',
  })
  @IsString({ message: 'Action requise' })
  @Length(5, 100, { message: 'Action entre 5 et 100 caractères' })
  action!: string;

  @ApiPropertyOptional({
    description: 'ID de la ressource concernée',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Resource ID invalide' })
  resourceId?: string;

  @ApiPropertyOptional({
    description: 'Type de ressource',
    example: 'patient',
  })
  @IsOptional()
  @IsString({ message: 'Type de ressource doit être une chaîne' })
  @Length(3, 50, { message: 'Type de ressource entre 3 et 50 caractères' })
  resourceType?: string;

  @ApiPropertyOptional({
    description: 'Contexte additionnel',
    example: {
      emergency: true,
      patientDepartmentId: '880e8400-e29b-41d4-a716-446655440003',
    },
  })
  @IsOptional()
  @IsObject({ message: 'Contexte doit être un objet JSON' })
  context?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'MFA fourni pour cette action',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'mfaProvided doit être un booléen' })
  mfaProvided?: boolean;
}

/**
 * Événement d'audit de sécurité
 */
export class SecurityAuditEventDto {
  @ApiProperty({
    description: "Type d'événement de sécurité",
    enum: SecurityEventType,
    example: SecurityEventType.LOGIN_SUCCESS,
  })
  @IsEnum(SecurityEventType, { message: "Type d'événement invalide" })
  eventType!: SecurityEventType;

  @ApiProperty({
    description: "ID de l'identity concernée",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId!: string;

  @ApiPropertyOptional({
    description: 'ID du membership concerné',
    example: '660e8400-e29b-41d4-a716-446655440001',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId?: string;

  @ApiProperty({
    description: 'Adresse IP source',
    example: '192.168.1.100',
  })
  @IsString({ message: 'Adresse IP requise' })
  @Matches(
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$|^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/,
    {
      message: 'Format adresse IP invalide',
    },
  )
  ipAddress!: string;

  @ApiPropertyOptional({
    description: 'User-Agent du client',
    example: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  })
  @IsOptional()
  @IsString({ message: 'User-Agent doit être une chaîne' })
  @Length(10, 500, { message: 'User-Agent entre 10 et 500 caractères' })
  userAgent?: string;

  @ApiProperty({
    description: "Succès de l'action",
    example: true,
  })
  @IsBoolean({ message: 'success doit être un booléen' })
  success!: boolean;

  @ApiPropertyOptional({
    description: "Raison de l'échec (si success = false)",
    example: 'Token binding invalid',
  })
  @IsOptional()
  @IsString({ message: 'Raison doit être une chaîne' })
  @Length(5, 500, { message: 'Raison entre 5 et 500 caractères' })
  reason?: string;

  @ApiPropertyOptional({
    description: 'ID de la structure concernée',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId?: string;

  @ApiPropertyOptional({
    description: 'Métadonnées additionnelles',
    example: {
      anomaliesDetected: ['UNUSUAL_IP_ADDRESS'],
      switchDurationMs: 5000,
    },
  })
  @IsOptional()
  @IsObject({ message: 'Métadonnées doivent être un objet JSON' })
  metadata?: Record<string, any>;

  @ApiProperty({
    description: "Niveau d'audit",
    enum: AuditLevel,
    example: AuditLevel.STANDARD,
  })
  @IsEnum(AuditLevel, { message: "Niveau d'audit invalide" })
  auditLevel!: AuditLevel;
}

/**
 * Configuration de sécurité par structure
 */
export class StructureSecurityConfigDto {
  @ApiProperty({
    description: 'ID de la structure',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId!: string;

  @ApiPropertyOptional({
    description: 'MFA obligatoire pour tous',
    example: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'mfaRequired doit être un booléen' })
  mfaRequired?: boolean;

  @ApiPropertyOptional({
    description: 'Token binding strict (IP incluse)',
    example: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'strictTokenBinding doit être un booléen' })
  strictTokenBinding?: boolean;

  @ApiPropertyOptional({
    description: 'Durée max session (minutes)',
    example: 480,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Durée session doit être un nombre' })
  @Min(30, { message: 'Durée session minimum 30 minutes' })
  @Max(1440, { message: 'Durée session maximum 24 heures' })
  maxSessionDurationMinutes?: number;

  @ApiPropertyOptional({
    description: 'Limite switches structure par heure',
    example: 10,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Limite switches doit être un nombre' })
  @Min(1, { message: 'Minimum 1 switch par heure' })
  @Max(100, { message: 'Maximum 100 switches par heure' })
  maxStructureSwitchesPerHour?: number;

  @ApiPropertyOptional({
    description: 'Break-glass autorisé',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'breakGlassEnabled doit être un booléen' })
  breakGlassEnabled?: boolean;

  @ApiPropertyOptional({
    description: 'Durée max break-glass (minutes)',
    example: 30,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Durée break-glass doit être un nombre' })
  @Min(5, { message: 'Durée break-glass minimum 5 minutes' })
  @Max(120, { message: 'Durée break-glass maximum 2 heures' })
  maxBreakGlassDurationMinutes?: number;

  @ApiPropertyOptional({
    description: 'Notifications sécurité activées',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'securityNotifications doit être un booléen' })
  securityNotifications?: boolean;

  @ApiPropertyOptional({
    description: 'Emails pour notifications sécurité',
    example: ['rssi@hopital.fr', 'dpo@hopital.fr'],
  })
  @IsOptional()
  @IsArray({ message: 'notificationEmails doit être un tableau' })
  @IsString({ each: true, message: 'Chaque email doit être une chaîne' })
  @ArrayMaxSize(10, { message: 'Maximum 10 emails de notification' })
  notificationEmails?: string[];

  @ApiPropertyOptional({
    description: 'Rétention logs audit (jours)',
    example: 2555,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Rétention logs doit être un nombre' })
  @Min(365, { message: 'Rétention minimum 1 an (365 jours)' })
  @Max(3650, { message: 'Rétention maximum 10 ans (3650 jours)' })
  auditLogRetentionDays?: number;
}

/**
 * Recherche dans les logs d'audit
 */
export class AuditSearchDto {
  @ApiPropertyOptional({
    description: "ID de l'identity à rechercher",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId?: string;

  @ApiPropertyOptional({
    description: "Types d'événements à filtrer",
    enum: SecurityEventType,
    isArray: true,
    example: [
      SecurityEventType.LOGIN_SUCCESS,
      SecurityEventType.STRUCTURE_SWITCH,
    ],
  })
  @IsOptional()
  @IsArray({ message: 'eventTypes doit être un tableau' })
  @IsEnum(SecurityEventType, {
    each: true,
    message: "Type d'événement invalide",
  })
  @ArrayMaxSize(20, { message: "Maximum 20 types d'événements" })
  eventTypes?: SecurityEventType[];

  @ApiPropertyOptional({
    description: 'Date de début (ISO 8601)',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de début invalide' })
  startDate?: string;

  @ApiPropertyOptional({
    description: 'Date de fin (ISO 8601)',
    example: '2024-01-31T23:59:59Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Adresse IP à rechercher',
    example: '192.168.1.100',
  })
  @IsOptional()
  @IsString({ message: 'Adresse IP doit être une chaîne' })
  @Matches(
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$|^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/,
    {
      message: 'Format adresse IP invalide',
    },
  )
  ipAddress?: string;

  @ApiPropertyOptional({
    description:
      'Succès uniquement (true), échecs uniquement (false), ou tous (non spécifié)',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'success doit être un booléen' })
  success?: boolean;

  @ApiPropertyOptional({
    description: "Niveau d'audit minimum",
    enum: AuditLevel,
    example: AuditLevel.SENSITIVE,
  })
  @IsOptional()
  @IsEnum(AuditLevel, { message: "Niveau d'audit invalide" })
  minAuditLevel?: AuditLevel;

  @ApiPropertyOptional({
    description: 'ID de la structure',
    example: '770e8400-e29b-41d4-a716-446655440002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId?: string;

  @ApiPropertyOptional({
    description: 'Page (pagination)',
    example: 1,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsNumber({}, { message: 'Page doit être un nombre' })
  @Min(1, { message: 'Page minimum 1' })
  @Max(1000, { message: 'Page maximum 1000' })
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Taille de page (pagination)',
    example: 50,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsIn([10, 20, 50, 100, 200], {
    message: 'Taille de page: 10, 20, 50, 100 ou 200',
  })
  limit?: number = 50;
}

/**
 * Réponses DTOs
 */
export class AccessDecisionResponseDto {
  @ApiProperty({ description: 'Accès autorisé' })
  allowed!: boolean;

  @ApiPropertyOptional({ description: 'Raison du refus' })
  reason?: string;

  @ApiProperty({ description: "Niveau d'audit requis" })
  auditLevel!: AuditLevel;

  @ApiPropertyOptional({ description: 'MFA requis pour cette action' })
  mfaRequired?: boolean;

  @ApiPropertyOptional({ description: "Conditions d'accès" })
  conditions?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Expiration de la décision (cache)' })
  expiresAt?: string;
}

export class PermissionOverrideResponseDto {
  @ApiProperty({ description: "ID de l'override" })
  id!: string;

  @ApiProperty({ description: 'ID de la structure' })
  structureId!: string;

  @ApiProperty({ description: 'ID du membership' })
  membershipId!: string;

  @ApiProperty({ description: 'Permission concernée' })
  permission!: string;

  @ApiProperty({ description: 'Action appliquée' })
  action!: PermissionAction;

  @ApiProperty({ description: 'Justification' })
  justification!: string;

  @ApiProperty({ description: 'Actif' })
  isActive!: boolean;

  @ApiProperty({ description: 'Date de création' })
  createdAt!: string;

  @ApiPropertyOptional({ description: "Date d'expiration" })
  expiresAt?: string;

  @ApiProperty({ description: 'Créé par (membership ID)' })
  createdBy!: string;
}

export class SecurityAuditResponseDto {
  @ApiProperty({ description: "ID de l'événement" })
  id!: string;

  @ApiProperty({ description: "Type d'événement" })
  eventType!: SecurityEventType;

  @ApiProperty({ description: "ID de l'identity" })
  identityId!: string;

  @ApiPropertyOptional({ description: 'Nom complet' })
  identityName?: string;

  @ApiPropertyOptional({ description: 'ID du membership' })
  membershipId?: string;

  @ApiProperty({ description: 'Timestamp' })
  timestamp!: string;

  @ApiProperty({ description: 'Adresse IP' })
  ipAddress!: string;

  @ApiPropertyOptional({ description: 'User-Agent' })
  userAgent?: string;

  @ApiProperty({ description: 'Succès' })
  success!: boolean;

  @ApiPropertyOptional({ description: 'Raison' })
  reason?: string;

  @ApiProperty({ description: "Niveau d'audit" })
  auditLevel!: AuditLevel;

  @ApiPropertyOptional({ description: 'ID de la structure' })
  structureId?: string;

  @ApiPropertyOptional({ description: 'Métadonnées' })
  metadata?: Record<string, any>;
}
