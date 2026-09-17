import {
  IsBoolean,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateResearchStudyDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title!: string;

  @ApiProperty({ description: "Objectif scientifique de l'étude" })
  @IsString()
  @MinLength(10)
  objective!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  protocolReference?: string;

  @ApiProperty({
    description:
      'Spec analytique gelée (AnalyticsQuerySpec étendu). Ne doit contenir aucun identifiant direct ni champ tenantId/userId/structureId.',
    type: Object,
  })
  @IsObject()
  spec!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Date d’expiration de l’étude (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @ApiPropertyOptional({
    description: 'Déclaration du demandeur : aucun identifiant direct (doit être vrai)',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  confirmsNoDirectIdentifiers?: boolean;
}
