import { Injectable, Logger, BadRequestException, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

/**
 * 🔒 EmailDomainWhitelistService - Sécurité domaines email
 *
 * OBJECTIFS:
 * - Empêcher invitations non-autorisées (gmail, hotmail, etc)
 * - Spécifique par structure (chaque hôpital a ses domaines)
 * - Config centralisée en Redis + DB
 * - Validation stricte des invitations
 *
 * CONFIGURATIONS:
 * - Global whitelist (env var): ALLOWED_EMAIL_DOMAINS=hopital.be,sante.fr
 * - Per-structure whitelist: structure peut avoir ses domaines
 * - Exceptions (admins spéciaux email)
 *
 * EXEMPLE:
 * Admin@hopital.be peut inviter:
 * ✅ medecin@hopital.be
 * ✅ dr.dupont@hopital.be
 * ✅ jean.martin@sante.be (si domaine permis)
 * ❌ random@gmail.com (sauf whitelist globale)
 */
@Injectable()
export class EmailDomainWhitelistService {
  private readonly logger = new Logger(EmailDomainWhitelistService.name);
  private readonly PREFIX = 'whitelist:domain:';
  private readonly EXCEPTION_PREFIX = 'whitelist:exception:';
  private readonly CACHE_TTL = 24 * 60 * 60 * 1000; // 24h

  // Domaines globaux allowés (du config)
  private globalAllowedDomains: string[] = [];

  constructor(
    private configService: ConfigService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache
  ) {
    this.initializeGlobalDomains();
  }

  /**
   * Initialiser domaines globaux depuis config
   */
  private initializeGlobalDomains(): void {
    const domainsEnv = this.configService.get<string>('ALLOWED_EMAIL_DOMAINS');
    if (domainsEnv) {
      this.globalAllowedDomains = domainsEnv
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter((d) => d.length > 0);

      this.logger.log(
        `✅ Domaines globaux chargés depuis ENV: ${this.globalAllowedDomains.join(', ')}`
      );
    } else {
      this.logger.warn('⚠️ ALLOWED_EMAIL_DOMAINS non défini - utilisation des domaines publics par défaut (gmail, outlook...)');
      // 💡 Fallback pour environnement de dev/test ou par défaut si pas configuré
      this.globalAllowedDomains = [
        'gmail.com',
        'yahoo.com',
        'yahoo.fr',
        'hotmail.com',
        'hotmail.fr',
        'outlook.com',
        'outlook.fr',
        'icloud.com',
      ];
    }
  }

  /**
   * Vérifier si un email est autorisé pour une structure
   *
   * @param email - Email à valider
   * @param structureId - ID de la structure
   * @throws BadRequestException si email non autorisé
   */
  async validateEmailForStructure(
    email: string,
    structureId: string
  ): Promise<void> {
    const lowercaseEmail = email.toLowerCase().trim();
    const domain = this.extractDomain(lowercaseEmail);

    // 1. Vérifier exceptions (admins spéciaux)
    const isException = await this.isEmailException(lowercaseEmail);
    if (isException) {
      this.logger.log(`✅ Email exception autorisé: ${lowercaseEmail}`);
      return;
    }

    // 2. Vérifier domaines globaux autorisés
    if (this.globalAllowedDomains.includes(domain)) {
      this.logger.log(`✅ Domaine global autorisé: ${domain}`);
      return;
    }

    // 3. Vérifier whitelist structure
    const structureWhitelist = await this.getStructureWhitelist(structureId);
    if (structureWhitelist.includes(domain)) {
      this.logger.log(
        `✅ Domaine autorisé pour structure: ${domain} (${structureId})`
      );
      return;
    }

    // 4. Refuser
    this.logger.warn(
      `❌ Email domaine non autorisé: ${lowercaseEmail} (domaine: ${domain})`
    );
    throw new BadRequestException(
      `Domaine email '${domain}' non autorisé pour cette structure`
    );
  }

  /**
   * Définir whitelist domaines pour une structure
   *
   * @param structureId - ID structure
   * @param domains - Tableau de domaines (hopital.be, sante.be, etc)
   */
  async setStructureWhitelist(
    structureId: string,
    domains: string[]
  ): Promise<void> {
    const normalized = domains
      .map((d) => d.toLowerCase().trim())
      .filter((d) => this.isValidDomain(d));

    const key = `${this.PREFIX}${structureId}`;

    try {
      await this.cacheManager.set(key, normalized, this.CACHE_TTL);
      this.logger.log(
        `✅ Whitelist structure mis à jour: ${structureId} → ${normalized.join(', ')}`
      );
    } catch (error) {
      this.logger.error(`❌ Erreur whitelist structure: ${error}`);
      throw error;
    }
  }

  /**
   * Obtenir whitelist domaines structure
   */
  async getStructureWhitelist(structureId: string): Promise<string[]> {
    const key = `${this.PREFIX}${structureId}`;
    try {
      const whitelist = (await this.cacheManager.get<string[]>(key)) || [];
      return whitelist;
    } catch (error) {
      this.logger.error(`❌ Erreur lecture whitelist: ${error}`);
      return [];
    }
  }

  /**
   * Ajouter email exception (admin spécial)
   */
  async addEmailException(email: string, reason?: string): Promise<void> {
    const normalized = email.toLowerCase().trim();
    const key = `${this.EXCEPTION_PREFIX}${normalized}`;

    try {
      await this.cacheManager.set(
        key,
        { email: normalized, addedAt: new Date(), reason },
        this.CACHE_TTL
      );
      this.logger.log(`✅ Exception email ajoutée: ${normalized} (${reason || 'N/A'})`);
    } catch (error) {
      this.logger.error(`❌ Erreur ajout exception: ${error}`);
    }
  }

  /**
   * Vérifier si email est exception
   */
  async isEmailException(email: string): Promise<boolean> {
    const normalized = email.toLowerCase().trim();
    const key = `${this.EXCEPTION_PREFIX}${normalized}`;

    try {
      const exception = await this.cacheManager.get<any>(key);
      return !!exception;
    } catch (error) {
      this.logger.error(`❌ Erreur vérification exception: ${error}`);
      return false;
    }
  }

  /**
   * Supprimer email exception
   */
  async removeEmailException(email: string): Promise<void> {
    const normalized = email.toLowerCase().trim();
    const key = `${this.EXCEPTION_PREFIX}${normalized}`;

    try {
      await this.cacheManager.del(key);
      this.logger.log(`✅ Exception email supprimée: ${normalized}`);
    } catch (error) {
      this.logger.error(`❌ Erreur suppression exception: ${error}`);
    }
  }

  /**
   * 🔍 UTILITAIRES PRIVÉS
   */

  /**
   * Extraire domaine d'email
   */
  private extractDomain(email: string): string {
    const parts = email.split('@');
    return (parts.length === 2 ? parts[1] : '') || '';
  }

  /**
   * Valider format domaine
   */
  private isValidDomain(domain: string): boolean {
    // Format basique: tld au moins 2 chars, domaine alphanumeric + tirets
    const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
    return domainRegex.test(domain);
  }

  /**
   * Obtenir liste complète de domaines autorisés
   */
  getGlobalAllowedDomains(): string[] {
    return [...this.globalAllowedDomains];
  }

  /**
   * Ajouter domaine global
   */
  addGlobalDomain(domain: string): void {
    const normalized = domain.toLowerCase().trim();
    if (
      this.isValidDomain(normalized) &&
      !this.globalAllowedDomains.includes(normalized)
    ) {
      this.globalAllowedDomains.push(normalized);
      this.logger.log(`✅ Domaine global ajouté: ${normalized}`);
    }
  }

  /**
   * Supprimer domaine global
   */
  removeGlobalDomain(domain: string): void {
    const normalized = domain.toLowerCase().trim();
    this.globalAllowedDomains = this.globalAllowedDomains.filter(
      (d) => d !== normalized
    );
    this.logger.log(`✅ Domaine global supprimé: ${normalized}`);
  }
}
