import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrencyRate } from './currency-rate.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

export type SupportedCurrency = 'FC' | 'FCFA' | 'USD' | 'EUR' | 'CDF';

// ✅ Taux par défaut (utilisés uniquement si aucun taux n'est défini par la structure)
export const DEFAULT_RATES: Record<string, number> = {
  FC_FCFA: 0.22,
  FC_USD: 0.0004,
  FC_EUR: 0.00037,
};

export interface AmountInMultipleCurrencies {
  FC: number;
  FCFA: number;
  USD: number;
  EUR: number;
  [key: string]: number;
}

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);
  private readonly CACHE_TTL = 3600; // 1 heure de cache pour les taux

  constructor(
    @InjectRepository(CurrencyRate)
    private readonly currencyRateRepo: Repository<CurrencyRate>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * Obtenir le taux de change entre deux devises pour une structure
   * @param from Devise source
   * @param to Devise cible
   * @param userId ID de la structure (tenant) - si non fourni, utilise les taux par défaut
   */
  async getRate(from: string, to: string, userId?: number): Promise<number> {
    if (from === to) {
      return 1.0;
    }

    // Vérifier le cache (par structure)
    const cacheKey = userId
      ? `currency:rate:${userId}:${from}:${to}`
      : `currency:rate:default:${from}:${to}`;
    const cached = await this.cacheManager.get<number>(cacheKey);
    if (cached !== undefined && cached !== null) {
      return cached;
    }

    // Si userId fourni, chercher les taux de la structure
    if (userId) {
      const rate = await this.currencyRateRepo.findOne({
        where: {
          userId,
          baseCurrency: from,
          targetCurrency: to,
          isActive: true,
        },
      });

      if (rate) {
        await this.cacheManager.set(
          cacheKey,
          parseFloat(rate.rate.toString()),
          this.CACHE_TTL * 1000,
        );
        return parseFloat(rate.rate.toString());
      }

      // Essayer la conversion inverse
      const inverseRate = await this.currencyRateRepo.findOne({
        where: {
          userId,
          baseCurrency: to,
          targetCurrency: from,
          isActive: true,
        },
      });

      if (inverseRate) {
        const inverted = 1 / parseFloat(inverseRate.rate.toString());
        await this.cacheManager.set(cacheKey, inverted, this.CACHE_TTL * 1000);
        return inverted;
      }
    }

    // ✅ Utiliser les taux par défaut si aucun taux défini par la structure
    const defaultKey = `${from}_${to}`;
    const defaultRate = DEFAULT_RATES[defaultKey];
    if (defaultRate !== undefined) {
      await this.cacheManager.set(cacheKey, defaultRate, this.CACHE_TTL * 1000);
      return defaultRate;
    }

    // Essayer l'inverse des taux par défaut
    const inverseDefaultKey = `${to}_${from}`;
    const inverseDefaultRate = DEFAULT_RATES[inverseDefaultKey];
    if (inverseDefaultRate !== undefined) {
      const inverted = 1 / inverseDefaultRate;
      await this.cacheManager.set(cacheKey, inverted, this.CACHE_TTL * 1000);
      return inverted;
    }

    this.logger.warn(
      `Aucun taux de change trouvé pour ${from} → ${to} (structure: ${userId || 'défaut'})`,
    );
    return 1.0;
  }

  /**
   * Convertir un montant d'une devise vers une autre
   * @param userId ID de la structure pour utiliser ses taux personnalisés
   */
  async convert(
    amount: number,
    from: string,
    to: string,
    userId?: number,
  ): Promise<number> {
    if (!amount || amount === 0) return 0;
    if (from === to) return amount;

    const rate = await this.getRate(from, to, userId);
    return amount * rate;
  }

  /**
   * Convertir un montant vers toutes les devises principales
   */
  async convertToAll(
    amount: number,
    fromCurrency: string = 'FC',
    userId?: number,
  ): Promise<AmountInMultipleCurrencies> {
    const currencies: SupportedCurrency[] = ['FC', 'FCFA', 'USD', 'EUR'];

    const result: any = {};

    for (const currency of currencies) {
      result[currency] = await this.convert(
        amount,
        fromCurrency,
        currency,
        userId,
      );
    }

    return result;
  }

  /**
   * Mettre à jour ou créer un taux de change pour une structure
   * @param userId ID de la structure (tenant)
   * @param staffId ID du staff qui fait la modification
   */
  async updateRate(
    from: string,
    to: string,
    rate: number,
    userId: number,
    staffId?: number,
  ): Promise<CurrencyRate> {
    // Chercher si un taux existe déjà pour cette structure
    let currencyRate = await this.currencyRateRepo.findOne({
      where: { userId, baseCurrency: from, targetCurrency: to },
    });

    if (currencyRate) {
      currencyRate.rate = rate;
      currencyRate.updatedAt = new Date();
      currencyRate.updatedByStaffId = staffId;
    } else {
      // ✅ Créer un nouveau taux pour cette structure
      currencyRate = this.currencyRateRepo.create({
        userId,
        baseCurrency: from,
        targetCurrency: to,
        rate,
        isActive: true,
        updatedByStaffId: staffId,
      });
    }

    const saved = await this.currencyRateRepo.save(currencyRate);

    // Invalider le cache pour cette structure (les deux sens)
    // Le taux peut être lu dans les deux directions (FC→USD et USD→FC)
    const cacheKey = `currency:rate:${userId}:${from}:${to}`;
    const cacheKeyInverse = `currency:rate:${userId}:${to}:${from}`;
    await this.cacheManager.del(cacheKey);
    await this.cacheManager.del(cacheKeyInverse);

    this.logger.log(
      `Taux de change mis à jour pour structure ${userId}: ${from} → ${to} = ${rate}`,
    );

    return saved;
  }

  /**
   * Obtenir tous les taux de change actifs pour une structure
   * Retourne les taux personnalisés + les taux par défaut si non définis
   */
  async getAllRates(userId: number): Promise<CurrencyRate[]> {
    // Récupérer les taux personnalisés de la structure
    const customRates = await this.currencyRateRepo.find({
      where: { userId, isActive: true },
      order: { baseCurrency: 'ASC', targetCurrency: 'ASC' },
    });

    // ✅ Construire la liste complète avec les taux par défaut si non définis
    const supportedTargets: SupportedCurrency[] = ['FCFA', 'USD', 'EUR'];
    const result: CurrencyRate[] = [];

    for (const target of supportedTargets) {
      const existing = customRates.find(
        (r) => r.baseCurrency === 'FC' && r.targetCurrency === target,
      );

      if (existing) {
        result.push(existing);
      } else {
        // Créer un taux virtuel avec la valeur par défaut
        const defaultKey = `FC_${target}`;
        const defaultRate = DEFAULT_RATES[defaultKey] || 1;

        result.push({
          id: 0, // ID virtuel
          userId,
          baseCurrency: 'FC',
          targetCurrency: target,
          rate: defaultRate,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as CurrencyRate);
      }
    }

    return result;
  }

  /**
   * Initialiser les taux par défaut pour une nouvelle structure
   */
  async initializeDefaultRates(userId: number): Promise<void> {
    const existingRates = await this.currencyRateRepo.count({
      where: { userId },
    });

    if (existingRates === 0) {
      this.logger.log(
        `Initialisation des taux par défaut pour la structure ${userId}`,
      );

      for (const [key, rate] of Object.entries(DEFAULT_RATES)) {
        const [from, to] = key.split('_');
        if (from && to) {
          await this.updateRate(from, to, rate, userId);
        }
      }
    }
  }

  /**
   * Formater un montant avec sa devise
   */
  formatAmount(amount: number, currency: string): string {
    const symbols: Record<string, string> = {
      FC: 'FC',
      FCFA: 'FCFA',
      USD: '$',
      EUR: '€',
      CDF: 'FC',
    };

    const symbol = symbols[currency] || currency;

    if (Math.abs(amount) >= 1000000) {
      return `${(amount / 1000000).toFixed(2)}M ${symbol}`;
    } else if (Math.abs(amount) >= 1000) {
      return `${(amount / 1000).toFixed(1)}K ${symbol}`;
    } else {
      return `${amount.toFixed(2)} ${symbol}`;
    }
  }

  /**
   * Retourner les taux par défaut (pour les utilisateurs non authentifiés)
   */
  async getDefaultRates(): Promise<any[]> {
    return [
      {
        id: 1,
        baseCurrency: 'FC',
        targetCurrency: 'FC',
        rate: 1,
        updatedAt: new Date().toISOString(),
        isActive: true,
      },
      {
        id: 2,
        baseCurrency: 'FC',
        targetCurrency: 'FCFA',
        rate: 0.22,
        updatedAt: new Date().toISOString(),
        isActive: true,
      },
      {
        id: 3,
        baseCurrency: 'FC',
        targetCurrency: 'USD',
        rate: 0.0004,
        updatedAt: new Date().toISOString(),
        isActive: true,
      },
      {
        id: 4,
        baseCurrency: 'FC',
        targetCurrency: 'EUR',
        rate: 0.00037,
        updatedAt: new Date().toISOString(),
        isActive: true,
      },
    ];
  }
}
