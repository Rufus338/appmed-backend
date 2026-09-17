import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsDate,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { RoomType } from '../hospitalization.entity';
import { DiagnosisInputDto } from '../../clinical-diagnosis/dto/diagnosis-input.dto';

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

  @ApiProperty({ enum: RoomType, default: RoomType.STANDARD, description: 'Type de chambre (Standard/VIP/VVIP)' })
  @IsEnum(RoomType)
  @IsOptional()
  roomType?: RoomType;

  @ApiProperty({ example: '101', required: false, description: 'Numéro de chambre' })
  @IsString()
  @IsOptional()
  room?: string;

  @ApiProperty({ example: '2', required: false, description: 'Numéro du lit' })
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

  @ApiProperty({ required: false, description: 'Détails du transfert (motif + destination)' })
  @IsString()
  @IsOptional()
  transferDetails?: string;

  @ApiProperty({
    required: false,
    type: [DiagnosisInputDto],
    description:
      'Diagnostics d’admission (optionnel). admissionReason reste le motif textuel.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosisInputDto)
  admissionDiagnoses?: DiagnosisInputDto[];
} 