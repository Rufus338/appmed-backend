import {
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ResearchConsentScope,
  ResearchConsentStatus,
} from '../enums/patient-research-consent.enums';

/** Décision de consentement recueillie auprès du patient (ou de son représentant). */
export class RecordResearchConsentDto {
  @ApiProperty({
    enum: [ResearchConsentStatus.GRANTED, ResearchConsentStatus.REFUSED],
    description: 'Décision explicite du patient',
  })
  @IsIn([ResearchConsentStatus.GRANTED, ResearchConsentStatus.REFUSED])
  status!: ResearchConsentStatus;

  @ApiPropertyOptional({
    enum: ResearchConsentScope,
    default: ResearchConsentScope.GENERAL_RESEARCH,
  })
  @IsOptional()
  @IsEnum(ResearchConsentScope)
  scope?: ResearchConsentScope;

  @ApiPropertyOptional({
    description: 'Étude concernée (obligatoire si scope = SPECIFIC_STUDY)',
  })
  @IsOptional()
  @IsUUID()
  studyId?: string;

  @ApiProperty({ description: 'Version du formulaire de consentement présenté' })
  @IsString()
  @MaxLength(20)
  consentVersion!: string;

  @ApiPropertyOptional({
    description:
      'Texte exact présenté au patient (traçabilité réglementaire, jamais modifié ensuite)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  consentText?: string;

  @ApiPropertyOptional({
    description: 'Référence de la preuve (document signé, registre, e-signature)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  evidenceReference?: string;

  @ApiPropertyOptional({ description: 'Fin de validité du consentement (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class WithdrawResearchConsentDto {
  @ApiProperty({ description: 'Motif du retrait (tracé)' })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}
