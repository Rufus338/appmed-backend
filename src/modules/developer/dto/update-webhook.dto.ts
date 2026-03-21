import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Min,
} from 'class-validator';

export class UpdateWebhookDto {
  @ApiPropertyOptional({ description: 'Nom du webhook' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'URL de destination' })
  @IsOptional()
  @IsUrl()
  url?: string;

  @ApiPropertyOptional({ description: 'Événements souscrits' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subscribedEvents?: string[];

  @ApiPropertyOptional({ description: 'Nombre max de tentatives' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxRetries?: number;

  @ApiPropertyOptional({ description: 'Timeout en ms' })
  @IsOptional()
  @IsNumber()
  @Min(100)
  timeoutMs?: number;

  @ApiPropertyOptional({ description: 'Actif ou non' })
  @IsOptional()
  isActive?: boolean;
}
