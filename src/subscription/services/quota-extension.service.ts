// src/subscription/services/quota-extension.service.ts
// Service pour gérer les extensions de quota (add-on IA)
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { QuotaExtension } from '../quota-extension.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';

@Injectable()
export class QuotaExtensionService {
  private readonly logger = new Logger(QuotaExtensionService.name);

  constructor(
    @InjectRepository(QuotaExtension)
    private readonly extensionRepo: Repository<QuotaExtension>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
  ) {}

  /**
   * Acheter une extension de quota IA
   * Prix: 5$ = 100 requêtes supplémentaires
   * Validité: jusqu'à fin du mois courant
   */
  async purchaseIaQuotaExtension(
    userId: number,
    plan: SubscriptionPlan,
  ): Promise<QuotaExtension> {
    // Les plans Entreprise ne peuvent pas acheter d'extensions (sur devis)
    if (plan.isEnterprise) {
      throw new Error('Les plans Entreprise ne peuvent pas acheter d\'extensions');
    }

    // Calculer la date d'expiration (fin du mois courant)
    const now = new Date();
    const expiresAt = new Date(now.getFullYear(), now.getMonth() + 1, 0); // Dernier jour du mois

    const extension = this.extensionRepo.create({
      userId,
      requestsTotal: 100,
      requestsUsed: 0,
      pricePaid: 5.0,
      expiresAt,
      isActive: true,
    });

    await this.extensionRepo.save(extension);
    this.logger.log(
      `Extension de quota achetée: user=${userId}, expiration=${expiresAt.toISOString()}`,
    );

    return extension;
  }

  /**
   * Obtenir les extensions actives pour un utilisateur
   */
  async getActiveExtensions(userId: number): Promise<QuotaExtension[]> {
    const now = new Date();
    return this.extensionRepo.find({
      where: {
        userId,
        isActive: true,
        expiresAt: MoreThanOrEqual(now),
      },
      order: {
        expiresAt: 'DESC',
      },
    });
  }

  /**
   * Obtenir le nombre total de requêtes IA disponibles (quotas + extensions)
   */
  async getTotalIaRequests(
    userId: number,
    planQuota: number | null,
  ): Promise<number> {
    // Si le quota du plan est illimité (null), retourner -1
    if (planQuota === null) {
      return -1;
    }

    // Obtenir les requêtes des extensions actives
    const extensions = await this.getActiveExtensions(userId);
    const extensionRequests = extensions.reduce(
      (sum, ext) => sum + ext.getRequestsRemaining(),
      0,
    );

    return planQuota + extensionRequests;
  }

  /**
   * Obtenir le nombre total de requêtes IA utilisées
   */
  async getTotalIaRequestsUsed(userId: number): Promise<number> {
    const extensions = await this.extensionRepo.find({
      where: { userId },
    });

    return extensions.reduce((sum, ext) => sum + ext.requestsUsed, 0);
  }

  /**
   * Utiliser une requête IA
   */
  async useIaRequest(userId: number): Promise<boolean> {
    // Chercher une extension avec des requêtes disponibles
    const extensions = await this.getActiveExtensions(userId);

    for (const ext of extensions) {
      if (ext.useRequest()) {
        await this.extensionRepo.save(ext);
        this.logger.debug(
          `Requête IA utilisée: user=${userId}, extension=${ext.id}, remaining=${ext.getRequestsRemaining()}`,
        );
        return true;
      }
    }

    return false;
  }

  /**
   * Obtenir les extensions expirées et les désactiver
   */
  async deactivateExpiredExtensions(): Promise<number> {
    const now = new Date();
    const expired = await this.extensionRepo.find({
      where: {
        isActive: true,
        expiresAt: LessThanOrEqual(now),
      },
    });

    for (const ext of expired) {
      ext.isActive = false;
      await this.extensionRepo.save(ext);
    }

    this.logger.log(`${expired.length} extensions expirées désactivées`);
    return expired.length;
  }

  /**
   * Vérifier si une extension approche sa limite (90%)
   */
  async getExtensionsApproachingLimit(userId: number): Promise<QuotaExtension[]> {
    const extensions = await this.getActiveExtensions(userId);
    return extensions.filter((ext) => ext.isApproachingLimit());
  }

  /**
   * Obtenir le statut des extensions pour l'UI
   */
  async getExtensionStatus(userId: number): Promise<{
    totalRequests: number;
    usedRequests: number;
    remainingRequests: number;
    extensions: Array<{
      id: number;
      requestsTotal: number;
      requestsUsed: number;
      requestsRemaining: number;
      usagePercent: number;
      expiresAt: Date;
      isApproachingLimit: boolean;
    }>;
  }> {
    const extensions = await this.getActiveExtensions(userId);

    const totalRequests = extensions.reduce(
      (sum, ext) => sum + ext.requestsTotal,
      0,
    );
    const usedRequests = extensions.reduce(
      (sum, ext) => sum + ext.requestsUsed,
      0,
    );
    const remainingRequests = extensions.reduce(
      (sum, ext) => sum + ext.getRequestsRemaining(),
      0,
    );

    return {
      totalRequests,
      usedRequests,
      remainingRequests,
      extensions: extensions.map((ext) => ({
        id: ext.id,
        requestsTotal: ext.requestsTotal,
        requestsUsed: ext.requestsUsed,
        requestsRemaining: ext.getRequestsRemaining(),
        usagePercent: ext.getUsagePercent(),
        expiresAt: ext.expiresAt,
        isApproachingLimit: ext.isApproachingLimit(),
      })),
    };
  }
}
