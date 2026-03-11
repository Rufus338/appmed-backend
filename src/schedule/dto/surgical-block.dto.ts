// 📁 src/schedule/dto/surgical-block.dto.ts
// DTOs pour la gestion du programme de bloc opératoire

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsInt,
  IsUUID,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  SurgicalBlockStatus,
  SurgicalPriority,
  AnesthesiaType,
} from '../entities/surgical-block.entity';

/**
 * DTO pour ajouter une intervention au programme de bloc
 */
export class CreateSurgicalBlockDto {
  @ApiProperty({
    description: 'Numéro de salle de bloc',
    example: 'BLOC-1',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  blockNumber!: string;

  @ApiProperty({
    description: 'ID du patient',
    example: 1,
  })
  @IsInt()
  @IsNotEmpty()
  patientId!: number;

  @ApiProperty({
    description: 'Heure de début prévue (HH:MM)',
    example: '08:00',
  })
  @IsString()
  @IsNotEmpty()
  scheduledStartTime!: string;

  @ApiProperty({
    description: 'Heure de fin prévue (HH:MM)',
    example: '10:00',
  })
  @IsString()
  @IsNotEmpty()
  scheduledEndTime!: string;

  @ApiProperty({
    description: 'Durée estimée en minutes',
    example: 90,
  })
  @IsInt()
  @Min(15)
  estimatedDurationMinutes!: number;

  @ApiProperty({
    description: 'Type d\'intervention',
    example: 'Appendicectomie',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  procedureType!: string;

  @ApiPropertyOptional({
    description: 'Description de l\'intervention',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  procedureDescription?: string;

  @ApiPropertyOptional({
    description: 'Priorité de l\'intervention',
    enum: SurgicalPriority,
    default: SurgicalPriority.ELECTIVE,
  })
  @IsOptional()
  @IsEnum(SurgicalPriority)
  priority?: SurgicalPriority;

  @ApiPropertyOptional({
    description: 'Type d\'anesthésie',
    enum: AnesthesiaType,
    default: AnesthesiaType.GENERAL,
  })
  @IsOptional()
  @IsEnum(AnesthesiaType)
  anesthesiaType?: AnesthesiaType;

  // Équipe chirurgicale
  @ApiProperty({
    description: 'ID du chirurgien principal (membership UUID)',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  surgeonMembershipId!: string;

  @ApiPropertyOptional({
    description: 'ID du chirurgien assistant (membership UUID)',
  })
  @IsOptional()
  @IsUUID()
  assistantSurgeonMembershipId?: string;

  @ApiProperty({
    description: "ID de l'anesthésiste (membership UUID)",
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  anesthesistMembershipId!: string;

  @ApiPropertyOptional({
    description: "ID de l'infirmier instrumentiste (membership UUID)",
  })
  @IsOptional()
  @IsUUID()
  instrumentistMembershipId?: string;

  @ApiPropertyOptional({
    description: "ID de l'infirmier circulant (membership UUID)",
  })
  @IsOptional()
  @IsUUID()
  circulatingNurseMembershipId?: string;

  @ApiPropertyOptional({
    description: 'Ordre dans le programme (1, 2, 3...)',
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  orderIndex?: number;

  @ApiPropertyOptional({
    description: 'Notes préopératoires',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  preoperativeNotes?: string;
}

/**
 * DTO pour mettre à jour une intervention
 */
export class UpdateSurgicalBlockDto {
  @ApiPropertyOptional({
    description: 'Heure de début prévue (HH:MM)',
  })
  @IsOptional()
  @IsString()
  scheduledStartTime?: string;

  @ApiPropertyOptional({
    description: 'Heure de fin prévue (HH:MM)',
  })
  @IsOptional()
  @IsString()
  scheduledEndTime?: string;

  @ApiPropertyOptional({
    description: 'Durée estimée en minutes',
  })
  @IsOptional()
  @IsInt()
  @Min(15)
  estimatedDurationMinutes?: number;

  @ApiPropertyOptional({
    description: 'Description de l\'intervention',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  procedureDescription?: string;

  @ApiPropertyOptional({
    description: 'Priorité de l\'intervention',
    enum: SurgicalPriority,
  })
  @IsOptional()
  @IsEnum(SurgicalPriority)
  priority?: SurgicalPriority;

  @ApiPropertyOptional({
    description: 'Type d\'anesthésie',
    enum: AnesthesiaType,
  })
  @IsOptional()
  @IsEnum(AnesthesiaType)
  anesthesiaType?: AnesthesiaType;

  @ApiPropertyOptional({
    description: 'ID du chirurgien assistant (membership UUID)',
  })
  @IsOptional()
  @IsUUID()
  assistantSurgeonMembershipId?: string;

  @ApiPropertyOptional({
    description: "ID de l'infirmier instrumentiste (membership UUID)",
  })
  @IsOptional()
  @IsUUID()
  instrumentistMembershipId?: string;

  @ApiPropertyOptional({
    description: "ID de l'infirmier circulant (membership UUID)",
  })
  @IsOptional()
  @IsUUID()
  circulatingNurseMembershipId?: string;

  @ApiPropertyOptional({
    description: 'Ordre dans le programme',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  orderIndex?: number;

  @ApiPropertyOptional({
    description: 'Notes préopératoires',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  preoperativeNotes?: string;
}

/**
 * DTO pour démarrer une intervention
 */
export class StartSurgeryDto {
  @ApiPropertyOptional({
    description: 'Notes de démarrage',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/**
 * DTO pour terminer une intervention
 */
export class CompleteSurgeryDto {
  @ApiPropertyOptional({
    description: 'Notes postopératoires',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  postoperativeNotes?: string;

  @ApiPropertyOptional({
    description: 'Complications éventuelles',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  complications?: string;
}

/**
 * DTO pour annuler/reporter une intervention
 */
export class CancelSurgeryDto {
  @ApiProperty({
    description: 'Raison de l\'annulation/report',
    example: 'Patient non à jeun',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({
    description: 'Nouvelle date/heure si report',
  })
  @IsOptional()
  @IsString()
  postponedTo?: string;
}

