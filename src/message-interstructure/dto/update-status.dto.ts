// src/message-interstructure/dto/update-status.dto.ts

import { IsOptional, IsString } from 'class-validator';
import { MessageStatus } from '../message-interstructure.entity';

export class UpdateStatusDto {
  status!: MessageStatus;

  @IsOptional()
  @IsString()
  commentaire!: string; // Pour ajouter un commentaire lors du changement de statut
}
