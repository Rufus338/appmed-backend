import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class TransferPatientDto {
  @ApiProperty({ example: 17, description: 'ID de la structure destinataire' })
  @IsNotEmpty()
  @IsNumber()
  targetUserId!: number;

  @ApiProperty({ example: 'Transfert pour avis spécialisé', required: false })
  @IsOptional()
  @IsString()
  message!: string;
}
