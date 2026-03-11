// src/payment/payment.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PaymentService } from './payment.service';
import { StripeGateway } from './gateways/stripe.gateway';
import { FlutterwaveGateway } from './gateways/flutterwave.gateway';
import { PayPalGateway } from './gateways/paypal.gateway';

@Module({
  imports: [ConfigModule],
  providers: [PaymentService, StripeGateway, FlutterwaveGateway, PayPalGateway],
  exports: [PaymentService, StripeGateway, FlutterwaveGateway, PayPalGateway],
})
export class PaymentModule {}

