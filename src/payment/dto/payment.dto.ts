// src/payment/dto/payment.dto.ts
import { IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaymentProvider } from '../interfaces/payment-gateway.interface';
import { PlanType } from '../../subscription/subscription.entity';

export class CreateCheckoutDto {
  @ApiProperty({
    enum: PlanType,
    description: 'Type de plan mensuel choisi',
    example: PlanType.PROFESSIONAL,
  })
  @IsEnum(PlanType)
  planType!: PlanType;

  @ApiProperty({
    enum: PaymentProvider,
    description: 'Provider de paiement (stripe, flutterwave, paypal). Si non spécifié, sélection automatique selon la région.',
    example: PaymentProvider.FLUTTERWAVE,
    required: false,
  })
  @IsEnum(PaymentProvider)
  @IsOptional()
  provider?: PaymentProvider;
}

