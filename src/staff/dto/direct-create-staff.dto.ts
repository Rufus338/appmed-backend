import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  IsUUID,
  Length,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { StaffRole } from '../entities/membership-role.entity';
import { StaffProfession } from '../../auth/entities/identity.entity';

export enum OnboardingChannel {
  /** Aucun envoi — l'admin communique les accès en personne */
  NONE = 'NONE',
  /** Envoi d'un email (si email fourni) */
  EMAIL = 'EMAIL',
  /** Envoi d'un OTP par SMS (activation requise) */
  SMS = 'SMS',
  /** Code à usage unique retourné à l'admin, communiqué en main propre */
  CODE = 'CODE',
}

/**
 * ➕ DirectCreateStaffDto
 *
 * Création directe d'un membre du staff par un administrateur, sans invitation
 * email obligatoire. Le téléphone E.164 peut être l'identifiant principal.
 *
 * Décisions produit:
 * - Email OU téléphone requis.
 * - Mot de passe minimum 8 caractères.
 * - Avec `initialPassword` (canal NONE/CODE) : compte ACTIVE + changement forcé.
 * - Sans mot de passe (canal SMS) : compte PENDING_ACTIVATION, OTP requis.
 */
export class DirectCreateStaffDto {
  @ApiProperty({ example: 'Jean' })
  @IsNotEmpty({ message: 'Prénom requis' })
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'.]+$/, {
    message: 'Prénom contient des caractères invalides',
  })
  prenom!: string;

  @ApiProperty({ example: 'Dupont' })
  @IsNotEmpty({ message: 'Nom requis' })
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'.]+$/, {
    message: 'Nom contient des caractères invalides',
  })
  nom!: string;

  @ApiPropertyOptional({ example: 'Paul' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  postnom?: string;

  @ApiPropertyOptional({
    description: 'Email (requis si téléphone absent)',
    example: 'jean.dupont@hopital.com',
  })
  @ValidateIf((o: DirectCreateStaffDto) => !o.phone)
  @IsNotEmpty({ message: 'Email requis si aucun téléphone fourni' })
  @IsEmail({}, { message: 'Email invalide' })
  email?: string;

  @ApiPropertyOptional({
    description: 'Téléphone E.164 ou local (requis si email absent)',
    example: '+243976543210',
  })
  @ValidateIf((o: DirectCreateStaffDto) => !o.email)
  @IsNotEmpty({ message: 'Téléphone requis si aucun email fourni' })
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: StaffProfession })
  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  @ApiPropertyOptional({ example: 'ORD-12345' })
  @IsOptional()
  @IsString()
  @Length(1, 50)
  numeroOrdre?: string;

  @ApiProperty({
    description: 'Rôle unique dans la structure (règle: un seul rôle actif)',
    enum: StaffRole,
    example: StaffRole.MEDECIN_SIMPLE,
  })
  @IsNotEmpty({ message: 'Rôle requis' })
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role!: StaffRole;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @ApiPropertyOptional({ example: 'Médecin généraliste' })
  @IsOptional()
  @IsString()
  @Length(1, 150)
  positionTitle?: string;

  @ApiPropertyOptional({ example: 'MAT-001' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  matricule?: string;

  @ApiProperty({
    description: "Mode d'activation du compte",
    enum: OnboardingChannel,
    default: OnboardingChannel.CODE,
  })
  @IsEnum(OnboardingChannel, { message: "Canal d'onboarding invalide" })
  onboardingChannel!: OnboardingChannel;

  @ApiPropertyOptional({
    description:
      'Mot de passe initial (min 8). Si fourni, le compte passe ACTIVE et devra être changé au 1er login.',
    example: 'TempPass123',
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Mot de passe: minimum 8 caractères' })
  initialPassword?: string;

  @ApiPropertyOptional({
    description: "ID de la structure (défaut: structure de l'admin)",
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID doit être UUID v4' })
  structureId?: string;
}
