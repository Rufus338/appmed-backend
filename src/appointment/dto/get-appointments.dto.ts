import { IsOptional, IsNumber, IsString, IsEnum, IsDateString, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { AppointmentStatus, AppointmentType, AppointmentPriority } from '../appointment.entity';

export class GetAppointmentsDto {
  @ApiPropertyOptional({ description: 'Curseur pour pagination' })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: 'Limite de résultats', default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number;

  @ApiPropertyOptional({ description: 'ID du patient' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  patientId?: number;

  @ApiPropertyOptional({ description: 'ID du membership du médecin (UUID)' })
  @IsOptional()
  @IsString()
  staffMembershipId?: string;

  @ApiPropertyOptional({ description: 'ID du département' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  departmentId?: number;

  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @ApiPropertyOptional({ enum: AppointmentType })
  @IsOptional()
  @IsEnum(AppointmentType)
  type?: AppointmentType;

  @ApiPropertyOptional({ enum: AppointmentPriority })
  @IsOptional()
  @IsEnum(AppointmentPriority)
  priority?: AppointmentPriority;

  @ApiPropertyOptional({ description: 'Date de début (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Date de fin (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Recherche texte' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Uniquement aujourd\'hui' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  today?: boolean;

  @ApiPropertyOptional({ description: 'Uniquement à venir' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  upcoming?: boolean;

  @ApiPropertyOptional({ description: 'Tri (ASC ou DESC)', default: 'ASC' })
  @IsOptional()
  @IsString()
  sort?: 'ASC' | 'DESC';

  @ApiPropertyOptional({ description: 'Inclure les rendez-vous archivés', default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeArchived?: boolean;
}

export class GetAvailableSlotsDto {
  @ApiPropertyOptional({ description: 'ID du membership du médecin (UUID)' })
  @IsOptional()
  @IsString()
  staffMembershipId?: string;

  @ApiPropertyOptional({ description: 'ID du département' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  departmentId?: number;

  @ApiPropertyOptional({ description: 'Date (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({ description: 'Date de début (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Date de fin (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Durée souhaitée en minutes', default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  durationMinutes?: number;
}

