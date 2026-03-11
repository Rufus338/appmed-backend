import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsDate,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { HospitalizationStatus, DischargeType } from '../hospitalization.entity';

export class CreateHospitalizationDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  patientId!: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  originConsultationId?: number;

  @ApiProperty({ description: 'ID du membership du médecin responsable (UUID)' })
  @IsNotEmpty()
  @IsString()
  responsibleDoctorMembershipId!: string;

  @ApiProperty({ description: 'Department ID' })
  @IsInt()
  @IsNotEmpty()
  departmentId!: number;

  @ApiProperty({ example: 'Pneumonie sévère nécessitant observation' })
  @IsString()
  @IsNotEmpty()
  admissionReason!: string;

  @ApiProperty({ type: Date })
  @Type(() => Date)
  @IsDate()
  @IsNotEmpty()
  admissionDate!: Date;

  @ApiProperty({ enum: HospitalizationStatus, default: HospitalizationStatus.ADMITTED })
  @IsEnum(HospitalizationStatus)
  @IsOptional()
  status?: HospitalizationStatus;

  @ApiProperty({ example: '204', required: false })
  @IsString()
  @IsOptional()
  room?: string;

  @ApiProperty({ example: 'B', required: false })
  @IsString()
  @IsOptional()
  bed?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  medicalNotes?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  treatmentPlan?: string;

  @ApiProperty({ enum: DischargeType, required: false })
  @IsEnum(DischargeType)
  @IsOptional()
  dischargeType?: DischargeType;

  @ApiProperty({ type: Date, required: false })
  @Type(() => Date)
  @IsDate()
  @IsOptional()
  dischargeDate?: Date;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  dischargeSummary?: string;
} 