// 📁 src/schedule/periodic/dto/create-periodic-schedule.dto.ts
// DTO pour créer un programme périodique

import { IsEnum, IsDateString, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PeriodicScheduleType } from '../enums/periodic-schedule-type.enum';
import { ScheduleType } from '../../entities/schedule-enums.entity';

export class CreatePeriodicScheduleDto {
  @ApiProperty({
    enum: PeriodicScheduleType,
    example: PeriodicScheduleType.WEEKLY,
    description: 'Type de période (hebdomadaire ou mensuelle)',
  })
  @IsEnum(PeriodicScheduleType)
  periodType!: PeriodicScheduleType;

  @ApiProperty({
    type: String,
    format: 'date',
    example: '2024-01-01',
    description: 'Date de début de la période (YYYY-MM-DD)',
  })
  @IsDateString()
  startDate!: string;

  @ApiProperty({
    type: String,
    format: 'date',
    example: '2024-01-31',
    description: 'Date de fin de la période (YYYY-MM-DD)',
  })
  @IsDateString()
  endDate!: string;

  @ApiProperty({
    enum: ScheduleType,
    example: ScheduleType.PERMANENCE,
    description: 'Type de programme (PERMANENCE, BLOC_OPERATOIRE)',
  })
  @IsEnum(ScheduleType)
  type!: ScheduleType;

  @ApiProperty({
    type: Number,
    example: 1,
    description: 'ID du département',
  })
  @IsInt()
  @Min(1)
  departmentId!: number;

  @ApiPropertyOptional({
    type: String,
    description: 'Notes générales sur le programme',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}

