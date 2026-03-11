// src/subscription/dto/subscription.dto.ts
// DTOs pour les abonnements MENSUELS
import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PlanType } from '../subscription.entity';

export class CreateSubscriptionDto {
  @ApiProperty({
    enum: PlanType,
    description: 'Type de plan mensuel choisi',
    example: PlanType.PROFESSIONAL,
  })
  @IsEnum(PlanType)
  planType!: PlanType;
}

export class ChangePlanDto {
  @ApiProperty({
    enum: PlanType,
    description: 'Nouveau type de plan mensuel',
    example: PlanType.ENTERPRISE,
  })
  @IsEnum(PlanType)
  planType!: PlanType;
}

export class CancelSubscriptionDto {
  @ApiProperty({
    description: 'Annuler immédiatement (sinon à la fin du mois)',
    default: false,
    required: false,
  })
  immediately?: boolean = false;
}
