// 📁 src/schedule/periodic/dto/add-daily-assignment.dto.ts
// DTO pour ajouter/modifier les assignations d'un jour dans un programme périodique
// ⚠️ REFACTORÉ : Utilise maintenant les créneaux (ScheduleSlot) et blocs (BlocAssignment)

import { IsDateString, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AddSlotDto } from './add-slot.dto';
import { AddBlocDto } from './add-bloc.dto';

export class AddDailyAssignmentDto {
  @ApiProperty({
    type: String,
    format: 'date',
    example: '2024-01-15',
    description: 'Date du jour (YYYY-MM-DD)',
  })
  @IsDateString()
  date!: string;

  // Pour PERMANENCE et GARDE: Créneaux horaires (A, B, C, AB)
  // ⚠️ IMPORTANT : Le staff n'est JAMAIS assigné directement au jour
  // Tout passe par les créneaux qui ont un superviseur + collaborateurs
  @ApiPropertyOptional({
    type: [AddSlotDto],
    description: 'Liste des créneaux horaires pour ce jour (A=Matin, B=Midi, C=Garde, AB=Journée)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddSlotDto)
  slots?: AddSlotDto[];

  // Pour BLOC_OPERATOIRE: Blocs opératoires (Bloc 1, Bloc 2, etc.)
  // ⚠️ IMPORTANT : Le staff n'est JAMAIS assigné directement au jour
  // Tout passe par les blocs qui ont un superviseur + collaborateurs
  @ApiPropertyOptional({
    type: [AddBlocDto],
    description: 'Liste des blocs opératoires pour ce jour (BLOC_1, BLOC_2, etc.)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddBlocDto)
  blocs?: AddBlocDto[];
}
