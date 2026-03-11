// 📁 src/schedule/periodic/dto/add-slot.dto.ts
// DTO pour ajouter un créneau (A, B, C, AB) à un jour

import { IsEnum, IsNotEmpty, IsOptional, IsString, IsArray, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { ScheduleSlotCode } from '../entities/schedule-slot.entity';

export class AddSlotStaffDto {
  @IsNotEmpty()
  @IsUUID()
  staffMembershipId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddSlotDto {
  @IsNotEmpty()
  @IsEnum(ScheduleSlotCode)
  code!: ScheduleSlotCode; // A, B, C, AB

  @IsNotEmpty()
  @IsUUID()
  supervisorMembershipId!: string; // Médecin superviseur obligatoire (membership UUID)

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddSlotStaffDto)
  collaborators?: AddSlotStaffDto[]; // Collaborateurs (optionnels)

  @IsOptional()
  @IsString()
  notes?: string;
}

