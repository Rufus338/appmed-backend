// src/message-interstructure/dto/avis-response.dto.ts

import { IsString, IsBoolean, IsEnum, IsOptional } from 'class-validator';

export enum AvisUrgency {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export class AvisResponseDto {
  @IsString()
  @IsOptional()
  diagnostic?: string;

  @IsString()
  @IsOptional()
  recommandations?: string;

  @IsString()
  @IsOptional()
  traitementPropose?: string;

  @IsBoolean()
  @IsOptional()
  needsTransfer?: boolean;

  @IsEnum(AvisUrgency)
  @IsOptional()
  urgency?: AvisUrgency;
}


