// 📁 src/schedule/periodic/dto/create-rotation-pattern.dto.ts
// DTO pour créer un modèle de roulement

import { IsString, IsEnum, IsOptional, IsArray, ValidateNested, IsNumber, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RotationPatternType } from '../entities/rotation-pattern.entity';
import { ScheduleSlotCode } from '../entities/schedule-slot.entity';
import { BlocNumber } from '../entities/bloc-assignment.entity';
import { ScheduleRole } from '../../entities/schedule-assignment.entity';

export class PatternSlotDto {
  @ApiProperty({ description: 'Jour de la semaine (0 = Dimanche, 1 = Lundi, ..., 6 = Samedi)', example: 1 })
  @IsNumber()
  dayOfWeek!: number;

  @ApiProperty({ enum: ScheduleSlotCode, description: 'Code du créneau (A, B, C, AB)', example: ScheduleSlotCode.A })
  @IsEnum(ScheduleSlotCode)
  slotCode!: ScheduleSlotCode;

  @ApiProperty({ description: 'ID du superviseur (membership UUID)', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  supervisorMembershipId!: string;

  @ApiPropertyOptional({ type: [String], description: 'IDs des collaborateurs (membership UUID) (optionnels)' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  collaboratorMembershipIds?: string[];
}

export class PatternBlocCollaboratorDto {
  @ApiProperty({ description: 'ID du staff (membership UUID)', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  staffMembershipId!: string;

  @ApiProperty({ enum: ScheduleRole, description: 'Rôle dans le bloc', example: ScheduleRole.CHIRURGIEN })
  @IsEnum(ScheduleRole)
  scheduleRole!: ScheduleRole;
}

export class PatternBlocDto {
  @ApiProperty({ description: 'Jour de la semaine (0 = Dimanche, 1 = Lundi, ..., 6 = Samedi)', example: 1 })
  @IsNumber()
  dayOfWeek!: number;

  @ApiProperty({ enum: BlocNumber, description: 'Numéro du bloc', example: BlocNumber.BLOC_1 })
  @IsEnum(BlocNumber)
  blocNumber!: BlocNumber;

  @ApiProperty({ description: 'ID du superviseur (membership UUID)', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  supervisorMembershipId!: string;

  @ApiPropertyOptional({ type: [PatternBlocCollaboratorDto], description: 'Collaborateurs (optionnels)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatternBlocCollaboratorDto)
  collaborators?: PatternBlocCollaboratorDto[];
}

export class CreateRotationPatternDto {
  @ApiProperty({ description: 'ID du programme (optionnel - peut être un modèle réutilisable)' })
  @IsOptional()
  @IsNumber()
  periodicScheduleId?: number;

  @ApiProperty({ description: 'Nom du pattern', example: 'Équipe A' })
  @IsString()
  name!: string;

  @ApiProperty({ enum: RotationPatternType, description: 'Type de pattern', example: RotationPatternType.WEEKLY })
  @IsEnum(RotationPatternType)
  patternType!: RotationPatternType;

  @ApiPropertyOptional({ type: [PatternSlotDto], description: 'Slots pour PERMANENCE/GARDE' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatternSlotDto)
  slots?: PatternSlotDto[];

  @ApiPropertyOptional({ type: [PatternBlocDto], description: 'Blocs pour BLOC_OPERATOIRE' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatternBlocDto)
  blocs?: PatternBlocDto[];

  @ApiPropertyOptional({ description: 'Notes sur le pattern' })
  @IsOptional()
  @IsString()
  notes?: string;
}

