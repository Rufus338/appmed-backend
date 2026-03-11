import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';

export class TransferPatientDto {
  @ApiProperty({ 
    example: 17, 
    description: 'ID numérique de la structure destinataire (optionnel si targetPublicId est fourni)',
    required: false 
  })
  @ValidateIf((o) => !o.targetPublicId)
  @IsNotEmpty({ message: 'targetUserId ou targetPublicId doit être fourni' })
  @IsNumber()
  targetUserId?: number;

  @ApiProperty({ 
    example: '07f4163c-fc20-4c69-821d-624f8da9ae20', 
    description: 'UUID public de la structure destinataire (optionnel si targetUserId est fourni)',
    required: false 
  })
  @ValidateIf((o) => !o.targetUserId)
  @IsNotEmpty({ message: 'targetUserId ou targetPublicId doit être fourni' })
  @IsUUID()
  targetPublicId?: string;

  @ApiProperty({ example: 'Transfert pour avis spécialisé', required: false })
  @IsOptional()
  @IsString()
  message?: string;
}
