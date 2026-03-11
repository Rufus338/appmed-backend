// src/message-interstructure/dto/create-message.dto.ts

import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
  IsUUID,
} from 'class-validator';
import { MessageType } from '../message-interstructure.entity';

export class CreateMessageDto {
  @IsNotEmpty()
  @IsNumber()
  receiverUserId!: number;

  @IsNotEmpty()
  @IsNumber()
  patientId!: number;

  @IsEnum(MessageType)
  type!: MessageType;

  @IsString()
  @IsNotEmpty()
  subject!: string;

  @IsString()
  @IsNotEmpty()
  content!: string;

  @IsOptional()
  @IsUUID()
  receiverStaffMembershipId?: string; // Pour notifier un membership précis si besoin
}
