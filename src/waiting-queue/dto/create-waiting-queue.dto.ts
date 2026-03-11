import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsDate,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { QueuePriority } from '../waiting-queue.entity';

export class CreateWaitingQueueDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  patientId!: number;

  @ApiProperty({ description: 'ID du département' })
  @IsNotEmpty()
  @IsInt()
  departmentId!: number;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  reasonForVisit?: string;

  @ApiProperty({ type: Date, required: false })
  @Type(() => Date)
  @IsDate()
  @IsOptional()
  registrationDate?: Date;

  @ApiProperty({ enum: QueuePriority, default: QueuePriority.NORMAL })
  @IsEnum(QueuePriority)
  @IsOptional()
  priority?: QueuePriority;

  @ApiProperty({ required: false })
  @IsUUID()
  @IsOptional()
  assignedStaffMembershipId?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  notes?: string;
} 