import { Injectable, Logger, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { randomBytes } from 'crypto';

/**
 * Interface pour une invitation persistée
 */
export interface StoredInvitation {
  id: string;
  /** Vide si invitation par téléphone uniquement (profil créé sans email) */
  email: string;
  structureId: string;
  departmentId?: number;
  roles: string[];
  invitedBy: string;
  token: string;
  expiresAt: number; // timestamp
  createdAt: number;
  acceptedAt?: number;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'CANCELLED';
  // ✅ Optional data collected later during the onboarding workflow
  phone?: string;
  // ✅ Resend tracking
  resendCount?: number;
  lastResendAt?: number; // timestamp
  // ✅ Rattachement multi-hôpitaux d'un profil existant
  identityId?: string;
  phoneE164?: string;
  channel?: 'EMAIL' | 'SMS' | 'CODE' | 'NONE';
  /**
   * ✅ SÉCURITÉ: provenance de l'invitation. Une invitation 'RESUME' est émise
   * par un endpoint public (sans preuve de possession de l'email) et ne doit
   * donc jamais permettre la création d'un compte.
   */
  origin?: 'ADMIN' | 'RESUME' | 'ATTACH' | 'SELF';
}

/**
 * 🔒 RedisInvitationStore - Stockage persistant des invitations
 *
 * SÉCURITÉ:
 * - Invitations en Redis (+ fallback DB si besoin)
 * - TTL auto (7 jours)
 * - Pas de perte au redémarrage
 * - Index tokenId → invitationId pour lookup rapide
 * - Cleanup automatique des expirations
 *
 * PERFORMANCE:
 * - O(1) lookup par token
 * - O(n) pour listByStructure (acceptable: <100 actives par structure)
 * - TTL Redis: 7 jours limite automatiquement
 */
@Injectable()
export class RedisInvitationStore {
  private readonly logger = new Logger(RedisInvitationStore.name);
  private readonly PREFIX = 'invitation:';
  private readonly TOKEN_INDEX = 'invitation:token:';
  private readonly STRUCTURE_INDEX = 'invitation:structure:';
  private readonly EXPIRATION_SECONDS = 7 * 24 * 60 * 60; // 7 jours

  constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) {}

  /**
   * Créer une invitation et la stocker
   */
  async create(
    invitation: Omit<StoredInvitation, 'id' | 'createdAt' | 'status'>,
  ): Promise<string> {
    const id = randomBytes(16).toString('hex');
    const now = Date.now();

    const stored: StoredInvitation = {
      ...invitation,
      id,
      createdAt: now,
      status: 'PENDING',
    };

    const key = `${this.PREFIX}${id}`;
    const tokenKey = `${this.TOKEN_INDEX}${invitation.token}`;
    const structureKey = `${this.STRUCTURE_INDEX}${invitation.structureId}`;

    try {
      // ✅ SECURITY: Set all cache entries with proper TTL (7 days)
      // Using Promise.all to ensure all operations complete
      await Promise.all([
        // Main invitation data storage
        this.cacheManager.set(key, stored, this.EXPIRATION_SECONDS * 1000),

        // Token index for fast lookup (CRITICAL - must succeed or token won't be findable)
        this.cacheManager.set(tokenKey, id, this.EXPIRATION_SECONDS * 1000),
      ]);

      // Structure index (separate to handle list append)
      let ids: string[] = (await this.cacheManager.get(structureKey)) || [];
      ids.push(id);
      await this.cacheManager.set(
        structureKey,
        ids,
        this.EXPIRATION_SECONDS * 1000,
      );

      this.logger.log(
        `✅ Invitation créée et stockée: ${id} | TTL: ${this.EXPIRATION_SECONDS}s`,
      );
      return id;
    } catch (error) {
      this.logger.error(
        `❌ Erreur stockage invitation: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  /**
   * Récupérer une invitation par ID
   */
  async getById(id: string): Promise<StoredInvitation | null> {
    try {
      const key = `${this.PREFIX}${id}`;
      const invitation = await this.cacheManager.get<StoredInvitation>(key);
      return invitation || null;
    } catch (error) {
      this.logger.error(`❌ Erreur récupération invitation ${id}: ${error}`);
      return null;
    }
  }

  /**
   * Récupérer une invitation par token
   */
  async getByToken(token: string): Promise<StoredInvitation | null> {
    try {
      const tokenKey = `${this.TOKEN_INDEX}${token}`;

      // ✅ SÉCURITÉ: ne jamais journaliser le token (secret d'invitation).
      this.logger.debug(`🔍 Searching invitation by token index`);

      const id = await this.cacheManager.get<string>(tokenKey);

      if (!id) {
        this.logger.warn(
          `⚠️  TOKEN INDEX NOT FOUND - invitation introuvable ou expirée`,
        );
        return null;
      }

      this.logger.debug(`✅ Found invitation ID: ${id}`);

      const invitation = await this.getById(id);

      if (!invitation) {
        this.logger.warn(
          `⚠️  INVITATION DATA NOT FOUND - ID: ${id} (was in TOKEN_INDEX but invitation expired?)`,
        );
        return null;
      }

      return invitation;
    } catch (error) {
      this.logger.error(
        `❌ Erreur lookup token: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  /**
   * Lister invitations d'une structure
   */
  async listByStructure(structureId: string): Promise<StoredInvitation[]> {
    try {
      const structureKey = `${this.STRUCTURE_INDEX}${structureId}`;
      const ids = (await this.cacheManager.get<string[]>(structureKey)) || [];

      const invitations: StoredInvitation[] = [];
      for (const id of ids) {
        const inv = await this.getById(id);
        if (inv) invitations.push(inv);
      }

      // Filtrer les expired
      return invitations.filter((i) => i.expiresAt > Date.now());
    } catch (error) {
      this.logger.error(`❌ Erreur list structure: ${error}`);
      return [];
    }
  }

  /**
   * Mettre à jour une invitation
   */
  async update(id: string, changes: Partial<StoredInvitation>): Promise<void> {
    try {
      const invitation = await this.getById(id);
      if (!invitation) throw new Error('Invitation not found');

      const updated = { ...invitation, ...changes };
      const key = `${this.PREFIX}${id}`;
      await this.cacheManager.set(key, updated, this.EXPIRATION_SECONDS * 1000);

      this.logger.log(`✅ Invitation mise à jour: ${id}`);
    } catch (error) {
      this.logger.error(`❌ Erreur update invitation: ${error}`);
      throw error;
    }
  }

  /**
   * Supprimer une invitation
   */
  async delete(id: string): Promise<void> {
    try {
      const invitation = await this.getById(id);
      if (!invitation) return;

      const key = `${this.PREFIX}${id}`;
      const tokenKey = `${this.TOKEN_INDEX}${invitation.token}`;
      const structureKey = `${this.STRUCTURE_INDEX}${invitation.structureId}`;

      await this.cacheManager.del(key);
      await this.cacheManager.del(tokenKey);

      // Remove from structure list
      const ids = (await this.cacheManager.get<string[]>(structureKey)) || [];
      const filtered = ids.filter((i) => i !== id);
      if (filtered.length > 0) {
        await this.cacheManager.set(
          structureKey,
          filtered,
          this.EXPIRATION_SECONDS * 1000,
        );
      } else {
        await this.cacheManager.del(structureKey);
      }

      this.logger.log(`✅ Invitation supprimée: ${id}`);
    } catch (error) {
      this.logger.error(`❌ Erreur suppression: ${error}`);
    }
  }

  /**
   * Cleanup invitations expirées (appelé par CronJob)
   */
  async cleanupExpired(): Promise<number> {
    this.logger.log('🧹 Nettoyage invitations expirées...');
    // Redis TTL gère la perte automatiquement
    // Cette méthode peut être utilisée pour nettoyage DB si nécessaire
    return 0;
  }

  /**
   * Générer token sécurisé
   */
  static generateToken(): string {
    return randomBytes(32).toString('hex');
  }
}
