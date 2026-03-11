// 📁 src/schedule/periodic/dto/create-periodic-bloc.dto.ts
// DTO pour créer un bloc opératoire dans un programme périodique
// Réutilise la structure de CreateSurgicalBlockDto mais avec référence à PeriodicDailyAssignment

import {
  IsString,
  IsInt,
  IsDateString,
  IsOptional,
  IsEnum,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SurgicalPriority,
  AnesthesiaType,
} from '../../entities/surgical-block.entity';

export class CreatePeriodicBlocDto {
  @ApiProperty({ type: String, example: 'BLOC-1', description: 'Numéro de salle de bloc' })
  @IsString()
  blockNumber!: string;

  @ApiProperty({ type: Number, example: 1, description: 'ID du patient' })
  @IsInt()
  @Min(1)
  patientId!: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2024-01-15T08:00:00Z',
    description: 'Heure de début prévue',
  })
  @IsDateString()
  scheduledStartTime!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2024-01-15T10:00:00Z',
    description: 'Heure de fin prévue',
  })
  @IsDateString()
  scheduledEndTime!: string;

  @ApiProperty({ type: Number, example: 120, description: 'Durée estimée en minutes' })
  @IsInt()
  @Min(15)
  @Max(720) // 12 heures max
  estimatedDurationMinutes!: number;

  @ApiProperty({ type: String, example: 'Chirurgie abdominale', description: 'Type d\'intervention' })
  @IsString()
  procedureType!: string;

  @ApiPropertyOptional({ type: String, description: 'Description de l\'intervention' })
  @IsOptional()
  @IsString()
  procedureDescription?: string;

  @ApiPropertyOptional({
    enum: SurgicalPriority,
    default: SurgicalPriority.ELECTIVE,
    description: 'Priorité de l\'intervention',
  })
  @IsOptional()
  @IsEnum(SurgicalPriority)
  priority?: SurgicalPriority;

  @ApiProperty({ enum: AnesthesiaType, example: AnesthesiaType.GENERAL, description: 'Type d\'anesthésie' })
  @IsEnum(AnesthesiaType)
  anesthesiaType!: AnesthesiaType;

  @ApiProperty({ type: String, example: '550e8400-e29b-41d4-a716-446655440000', description: 'ID du chirurgien principal (membership UUID)' })
  @IsUUID()
  surgeonMembershipId!: string;

  @ApiPropertyOptional({ type: String, description: 'ID du chirurgien assistant (membership UUID)' })
  @IsOptional()
  @IsUUID()
  assistantSurgeonMembershipId?: string;

  @ApiProperty({ type: String, example: '550e8400-e29b-41d4-a716-446655440000', description: 'ID de l\'anesthésiste (membership UUID)' })
  @IsUUID()
  anesthesistMembershipId!: string;

  @ApiPropertyOptional({ type: String, description: 'ID de l\'infirmier instrumentiste (membership UUID)' })
  @IsOptional()
  @IsUUID()
  instrumentistMembershipId?: string;

  @ApiPropertyOptional({ type: String, description: 'ID de l\'infirmier circulant (membership UUID)' })
  @IsOptional()
  @IsUUID()
  circulatingNurseMembershipId?: string;

  @ApiPropertyOptional({ type: Number, default: 0, description: 'Ordre dans la journée' })
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @ApiPropertyOptional({ type: String, description: 'Notes préopératoires' })
  @IsOptional()
  @IsString()
  preoperativeNotes?: string;
}

