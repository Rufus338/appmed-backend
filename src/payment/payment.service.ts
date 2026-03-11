// src/payment/payment.service.ts
// Service centralisé pour gérer toutes les passerelles de paiement
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from './interfaces/payment-gateway.interface';
import { StripeGateway } from './gateways/stripe.gateway';
import { FlutterwaveGateway } from './gateways/flutterwave.gateway';
import { PayPalGateway } from './gateways/paypal.gateway';
import { PaymentGatewayInterface } from './interfaces/payment-gateway.interface';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly gateways: Map<PaymentProvider, PaymentGatewayInterface> = new Map();

  constructor(
    private configService: ConfigService,
    private stripeGateway: StripeGateway,
    private flutterwaveGateway: FlutterwaveGateway,
    private paypalGateway: PayPalGateway,
  ) {
    // Enregistrer toutes les passerelles disponibles
    this.gateways.set(PaymentProvider.STRIPE, this.stripeGateway);
    this.gateways.set(PaymentProvider.FLUTTERWAVE, this.flutterwaveGateway);
    this.gateways.set(PaymentProvider.PAYPAL, this.paypalGateway);
  }

  /**
   * Obtenir une passerelle par son provider
   */
  getGateway(provider: PaymentProvider): PaymentGatewayInterface {
    const gateway = this.gateways.get(provider);
    if (!gateway) {
      throw new BadRequestException(`Passerelle ${provider} non disponible`);
    }
    return gateway;
  }

  /**
   * Obtenir la passerelle par défaut selon la région
   */
  getDefaultGateway(country?: string): PaymentGatewayInterface {
    // Pour l'Afrique, privilégier Flutterwave
    const africanCountries = [
      'SN', // Sénégal
      'CI', // Côte d'Ivoire
      'CM', // Cameroun
      'KE', // Kenya
      'GH', // Ghana
      'NG', // Nigeria
      'ZA', // Afrique du Sud
      'TG', // Togo
      'BJ', // Bénin
      'BF', // Burkina Faso
      'ML', // Mali
    ];

    if (country && africanCountries.includes(country.toUpperCase())) {
      return this.getGateway(PaymentProvider.FLUTTERWAVE);
    }

    // Par défaut, utiliser Stripe
    return this.getGateway(PaymentProvider.STRIPE);
  }

  /**
   * Lister toutes les passerelles disponibles
   */
  getAvailableGateways(): PaymentProvider[] {
    return Array.from(this.gateways.keys());
  }

  /**
   * Vérifier si une passerelle est configurée
   */
  isGatewayConfigured(provider: PaymentProvider): boolean {
    try {
      const gateway = this.getGateway(provider);
      return gateway !== null;
    } catch {
      return false;
    }
  }
}

