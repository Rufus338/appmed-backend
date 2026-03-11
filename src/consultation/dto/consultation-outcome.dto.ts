import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ConsultationOutcome } from '../consultation.entity';

export class ConsultationOutcomeDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  consultationId!: number;

  @ApiProperty({ enum: ConsultationOutcome })
  @IsEnum(ConsultationOutcome)
  @IsNotEmpty()
  outcome!: ConsultationOutcome;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  outcomeNotes?: string;

  @ApiProperty({ required: false, description: 'Department ID for hospitalization' })
  @IsInt()
  @IsOptional()
  hospitalizationDepartmentId?: number;
} 