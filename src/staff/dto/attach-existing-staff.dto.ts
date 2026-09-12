import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { StaffRole } from '../entities/membership-role.entity';
import { OnboardingChannel } from './direct-create-staff.dto';

/**
 * 🔗 AttachExistingStaffDto
 *
 * Rattachement d'un profil `Identity` EXISTANT (créé par un autre hôpital)
 * à la structure courante. Requiert le consentement de la personne :
 * un code (OTP SMS ou code manuel) doit être validé avant que le
 * `StaffMembership` passe de PENDING_ACTIVATION à ACTIVE.
 */
export class AttachExistingStaffDto {
  @ApiPropertyOptional({
    description: 'Téléphone E.164 du profil à rattacher',
    example: '+243976543210',
  })
  @ValidateIf((o: AttachExistingStaffDto) => !o.email && !o.identityPublicId)
  @IsNotEmpty({ message: 'Téléphone, email ou publicId requis' })
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'Email du profil à rattacher' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ description: 'Identifiant public (public_id) du profil' })
  @IsOptional()
  @IsUUID(4, { message: 'public_id doit être un UUID v4' })
  identityPublicId?: string;

  @ApiProperty({
    enum: StaffRole,
    example: StaffRole.INFIRMIER_SIMPLE,
  })
  @IsNotEmpty({ message: 'Rôle requis' })
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role!: StaffRole;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @ApiPropertyOptional({ example: 'Infirmier de bloc' })
  @IsOptional()
  @IsString()
  @Length(1, 150)
  positionTitle?: string;

  @ApiProperty({
    enum: OnboardingChannel,
    default: OnboardingChannel.CODE,
    description: 'Canal de validation du consentement (SMS ou CODE)',
  })
  @IsEnum(OnboardingChannel, { message: "Canal d'onboarding invalide" })
  onboardingChannel!: OnboardingChannel;

  @ApiPropertyOptional({
    description: "ID de la structure (défaut: structure de l'admin)",
  })
  @IsOptional()
  @IsUUID(4, { message: 'Structure ID doit être UUID v4' })
  structureId?: string;
}

/**
 * ✅ VerifyAttachmentDto
 *
 * Validation du code de consentement par la personne rattachée.
 * Le membership passe alors à ACTIVE.
 */
export class VerifyAttachmentDto {
  @ApiProperty({ description: 'Code à 6 chiffres reçu', example: '123456' })
  @IsNotEmpty({ message: 'Code requis' })
  @IsString()
  @Length(4, 8, { message: 'Code invalide' })
  code!: string;

  @ApiProperty({ description: 'Téléphone E.164 ou email du profil' })
  @IsNotEmpty({ message: 'Identifiant requis' })
  @IsString()
  identifier!: string;

  @ApiProperty({ description: 'ID de la structure' })
  @IsNotEmpty()
  @IsUUID(4, { message: 'Structure ID doit être UUID v4' })
  structureId!: string;
}
