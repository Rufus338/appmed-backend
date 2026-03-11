import { PartialType } from '@nestjs/swagger';
import { IsOptional, IsEnum, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateAppointmentDto } from './create-appointment.dto';
import { AppointmentStatus } from '../appointment.entity';

export class UpdateAppointmentDto extends PartialType(CreateAppointmentDto) {
  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;
}

export class ConfirmAppointmentDto {
  @ApiPropertyOptional({ description: 'Notes de confirmation' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelAppointmentDto {
  @ApiPropertyOptional({ description: 'Raison d\'annulation' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RescheduleAppointmentDto {
  @ApiPropertyOptional({ description: 'Nouvelle date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  newDate?: string;

  @ApiPropertyOptional({ description: 'Nouvelle heure de début (HH:MM)' })
  @IsOptional()
  @IsString()
  newStartTime?: string;

  @ApiPropertyOptional({ description: 'Raison du report' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CheckInDto {
  @ApiPropertyOptional({ description: 'Notes d\'arrivée' })
  @IsOptional()
  @IsString()
  notes?: string;
}

