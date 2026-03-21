import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  Length,
  Matches,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 📝 VerifyInvitationRequestDto - Validate admin's invitation request payload
 *
 * CONTEXTE:
 * - Used in POST /api/staff/verify-invitation
 * - Admin creates invitation for a new staff member
 * - Replaces the previous @Body() dto: any
 *
 * SÉCURITÉ:
 * - Validates email format
 * - Sanitizes name fields (regex blocks injection)
 * - Validates roles array
 * - Length limits prevent buffer overflow
 */
export class VerifyInvitationRequestDto {
  @ApiProperty({
    description: 'Email du staff à inviter',
    example: 'jean.martin@hopital.be',
  })
  @IsNotEmpty({ message: 'Email requis' })
  @IsEmail({}, { message: 'Email invalide' })
  email!: string;

  @ApiProperty({
    description: 'Prénom du staff',
    example: 'Jean',
  })
  @IsNotEmpty({ message: 'Prénom requis' })
  @IsString({ message: 'Prénom doit être texte' })
  @Length(1, 100, { message: 'Prénom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Prénom: caractères valides uniquement (lettres, espaces, tirets)',
  })
  prenom!: string;

  @ApiProperty({
    description: 'Nom du staff',
    example: 'Martin',
  })
  @IsNotEmpty({ message: 'Nom requis' })
  @IsString({ message: 'Nom doit être texte' })
  @Length(1, 100, { message: 'Nom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom: caractères valides uniquement (lettres, espaces, tirets)',
  })
  nom!: string;

  @ApiPropertyOptional({
    description: 'Postnom du staff (optionnel)',
    example: 'Paul',
  })
  @IsOptional()
  @IsString({ message: 'Postnom doit être texte' })
  @Length(1, 100, { message: 'Postnom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]*$/, {
    message: 'Postnom: caractères valides uniquement',
  })
  postnom?: string;

  @ApiPropertyOptional({
    description: 'Rôles à assigner (array)',
    example: ['MEDECIN_SIMPLE'],
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'Roles doit être un tableau' })
  @IsString({ each: true, message: 'Chaque rôle doit être texte' })
  roles?: string[];

  @ApiPropertyOptional({
    description: 'Department ID (optionnel)',
    example: 1,
  })
  @IsOptional()
  @IsNumber({}, { message: 'DepartmentId doit être un nombre' })
  departmentId?: number;
}
