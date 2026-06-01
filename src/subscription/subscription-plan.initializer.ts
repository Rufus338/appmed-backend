// src/subscription/subscription-plan.initializer.ts
// Initialiser les plans d'abonnement au startup de l'application
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SubscriptionPlanService } from './services/subscription-plan.service';

@Injectable()
export class SubscriptionPlanInitializer implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionPlanInitializer.name);

  constructor(private readonly planService: SubscriptionPlanService) {}

  async onModuleInit(): Promise<void> {
    try {
      this.logger.log('Initialisation des plans d\'abonnement...');
      await this.planService.initializePlans();
      this.logger.log('Plans d\'abonnement initialisés avec succès');
    } catch (error) {
      this.logger.error('Erreur lors de l\'initialisation des plans', error);
      // Ne pas arrêter l'application, log seulement
    }
  }
}
