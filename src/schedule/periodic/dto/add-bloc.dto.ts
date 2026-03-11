// 📁 src/schedule/periodic/dto/add-bloc.dto.ts
// DTO pour ajouter un bloc opératoire (Bloc 1, Bloc 2, etc.) à un jour

import { IsEnum, IsNotEmpty, IsOptional, IsString, IsArray, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { BlocNumber } from '../entities/bloc-assignment.entity';
import { ScheduleRole } from '../../entities/schedule-assignment.entity';

export class AddBlocStaffDto {
  @IsNotEmpty()
  @IsUUID()
  staffMembershipId!: string;

  @IsNotEmpty()
  @IsEnum(ScheduleRole)
  scheduleRole!: ScheduleRole; // CHIRURGIEN, ANESTHESISTE, INSTRUMENTISTE, etc.

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddBlocDto {
  @IsNotEmpty()
  @IsEnum(BlocNumber)
  blocNumber!: BlocNumber; // BLOC_1, BLOC_2, etc.

  @IsNotEmpty()
  @IsUUID()
  supervisorMembershipId!: string; // Médecin superviseur obligatoire (membership UUID)

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddBlocStaffDto)
  collaborators?: AddBlocStaffDto[]; // Collaborateurs (optionnels)

  @IsOptional()
  @IsString()
  notes?: string;
}

