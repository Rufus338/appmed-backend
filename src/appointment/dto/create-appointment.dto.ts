import { IsNotEmpty, IsOptional, IsNumber, IsString, IsEnum, IsDateString, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentType, AppointmentPriority } from '../appointment.entity';

export class CreateAppointmentDto {
  @ApiProperty({ description: 'ID du patient' })
  @IsNotEmpty()
  @IsNumber()
  patientId!: number;

  @ApiProperty({ 
    description: 'ID du membership du médecin (UUID)',
    example: '550e8400-e29b-41d4-a716-446655440000'
  })
  @IsNotEmpty()
  @IsString()
  staffMembershipId!: string; // UUID du StaffMembership

  @ApiPropertyOptional({ description: 'ID du département' })
  @IsOptional()
  @IsNumber()
  departmentId?: number;

  @ApiProperty({ description: 'Date du RDV (YYYY-MM-DD)' })
  @IsNotEmpty()
  @IsDateString()
  appointmentDate!: string;

  @ApiProperty({ description: 'Heure de début (HH:MM)', example: '09:00' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, { message: 'Format heure invalide (HH:MM)' })
  startTime!: string;

  @ApiPropertyOptional({ description: 'Heure de fin (HH:MM)', example: '09:30' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, { message: 'Format heure invalide (HH:MM)' })
  endTime?: string;

  @ApiPropertyOptional({ description: 'Durée en minutes', default: 30 })
  @IsOptional()
  @IsNumber()
  durationMinutes?: number;

  @ApiPropertyOptional({ enum: AppointmentType, default: AppointmentType.FIRST_VISIT })
  @IsOptional()
  @IsEnum(AppointmentType)
  type?: AppointmentType;

  @ApiPropertyOptional({ enum: AppointmentPriority, default: AppointmentPriority.NORMAL })
  @IsOptional()
  @IsEnum(AppointmentPriority)
  priority?: AppointmentPriority;

  @ApiPropertyOptional({ description: 'Motif du RDV' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Notes internes' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Notes du patient' })
  @IsOptional()
  @IsString()
  patientNotes?: string;

  @ApiPropertyOptional({ description: 'Couleur pour le calendrier' })
  @IsOptional()
  @IsString()
  color?: string;
}

