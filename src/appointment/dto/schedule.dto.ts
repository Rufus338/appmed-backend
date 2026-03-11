import { IsNotEmpty, IsOptional, IsNumber, IsString, IsBoolean, IsDateString, Matches, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateRecurringScheduleDto {
  @ApiProperty({ description: 'ID du membership du médecin (UUID)' })
  @IsNotEmpty()
  @IsString()
  staffMembershipId!: string;

  @ApiPropertyOptional({ description: 'ID du département' })
  @IsOptional()
  @IsNumber()
  departmentId?: number;

  @ApiProperty({ description: 'Jour de la semaine (0=Dimanche, 1=Lundi, ..., 6=Samedi)' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ description: 'Heure de début (HH:MM)', example: '08:00' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  startTime!: string;

  @ApiProperty({ description: 'Heure de fin (HH:MM)', example: '17:00' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  endTime!: string;

  @ApiPropertyOptional({ description: 'Début pause (HH:MM)', example: '12:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  breakStartTime?: string;

  @ApiPropertyOptional({ description: 'Fin pause (HH:MM)', example: '13:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  breakEndTime?: string;

  @ApiPropertyOptional({ description: 'Durée créneaux en minutes', default: 30 })
  @IsOptional()
  @IsNumber()
  slotDurationMinutes?: number;

  @ApiPropertyOptional({ description: 'Max RDV simultanés', default: 1 })
  @IsOptional()
  @IsNumber()
  maxConcurrentAppointments?: number;

  @ApiPropertyOptional({ description: 'Date début validité (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional({ description: 'Date fin validité (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  validUntil?: string;
}

export class UpdateRecurringScheduleDto {
  @ApiPropertyOptional({ description: 'Heure de début (HH:MM)' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  startTime?: string;

  @ApiPropertyOptional({ description: 'Heure de fin (HH:MM)' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
  endTime?: string;

  @ApiPropertyOptional({ description: 'Début pause (HH:MM)' })
  @IsOptional()
  @IsString()
  breakStartTime?: string;

  @ApiPropertyOptional({ description: 'Fin pause (HH:MM)' })
  @IsOptional()
  @IsString()
  breakEndTime?: string;

  @ApiPropertyOptional({ description: 'Durée créneaux en minutes' })
  @IsOptional()
  @IsNumber()
  slotDurationMinutes?: number;

  @ApiPropertyOptional({ description: 'Max RDV simultanés' })
  @IsOptional()
  @IsNumber()
  maxConcurrentAppointments?: number;

  @ApiPropertyOptional({ description: 'Actif' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Date début validité' })
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional({ description: 'Date fin validité' })
  @IsOptional()
  @IsDateString()
  validUntil?: string;
}

export class CreateScheduleExceptionDto {
  @ApiProperty({ description: 'ID du membership du médecin (UUID)' })
  @IsNotEmpty()
  @IsString()
  staffMembershipId!: string;

  @ApiProperty({ description: 'Date (YYYY-MM-DD)' })
  @IsNotEmpty()
  @IsDateString()
  date!: string;

  @ApiPropertyOptional({ description: 'Type: BLOCKED, EXTENDED, REDUCED', default: 'BLOCKED' })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ description: 'Nouvelle heure début (pour EXTENDED/REDUCED)' })
  @IsOptional()
  @IsString()
  startTime?: string;

  @ApiPropertyOptional({ description: 'Nouvelle heure fin (pour EXTENDED/REDUCED)' })
  @IsOptional()
  @IsString()
  endTime?: string;

  @ApiPropertyOptional({ description: 'Raison (Congé, Formation, etc.)' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Toute la journée', default: true })
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;
}

export class GetScheduleDto {
  @ApiPropertyOptional({ description: 'ID du membership du médecin (UUID)' })
  @IsOptional()
  @IsString()
  staffMembershipId?: string;

  @ApiPropertyOptional({ description: 'Date de début' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Date de fin' })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

