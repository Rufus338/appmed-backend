import {
  IsEmail,
  IsNotEmpty,
  IsBoolean,
  IsOptional,
  IsUUID,
  IsString,
  Length,
} from 'class-validator';

/**
 * DTO for verifying invitation and creating new Identity
 *
 * Used in: POST /api/staff/verify-invitation
 */
export class VerifyInvitationDto {
  @IsUUID(4, { message: 'Verification token invalide' })
  @IsNotEmpty({ message: 'Verification token requis' })
  verificationToken!: string;

  @IsBoolean({ message: 'acceptTerms doit être booléen' })
  @IsNotEmpty({ message: 'Vous devez accepter les conditions' })
  acceptTerms!: boolean;

  @IsBoolean({ message: 'consentGDPR doit être booléen' })
  @IsNotEmpty({ message: 'Vous devez accepter le traitement RGPD' })
  consentGDPR!: boolean;

  @IsOptional()
  @IsString({ message: 'Numéro de téléphone invalide' })
  @Length(10, 20, { message: 'Téléphone entre 10 et 20 caractères' })
  phone?: string;
}

/**
 * DTO for accepting verified invitation
 *
 * Used in: POST /api/staff/accept-verified-invitation/:token
 */
export class AcceptVerifiedInvitationDto {
  @IsNotEmpty({ message: 'Token requis' })
  @IsString()
  token!: string;

  @IsNotEmpty({ message: 'Mot de passe requis pour nouvelle identity' })
  @IsString({ message: 'Mot de passe doit être texte' })
  @Length(12, 128, { message: 'Mot de passe : 12-128 caractères' })
  password!: string;

  @IsBoolean()
  @IsNotEmpty()
  acceptTerms!: boolean;
}

/**
 * DTO for selecting a structure after multi-structure login
 *
 * Used in: POST /api/auth/select-structure
 */
export class SelectStructureDto {
  @IsUUID(4, { message: 'Structure ID invalide' })
  @IsNotEmpty({ message: 'Structure ID requis' })
  structureId!: string;

  @IsUUID(4, { message: 'Membership ID invalide' })
  @IsNotEmpty({ message: 'Membership ID requis' })
  membershipId!: string;

  @IsOptional()
  departmentId?: number;
}

/**
 * Response after selecting structure
 */
export interface SelectStructureResponseDto {
  contextAccessToken: string;
  expiresIn: number;
  refreshToken?: string;
  structureInfo: {
    id: string;
    name: string;
    departments?: any[];
  };
}
