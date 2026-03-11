// 📁 src/offline/services/kill-switch.service.ts
// Service de gestion du kill-switch serveur

import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import {
  KillSwitch,
  KillSwitchLevel,
  KillSwitchReason,
  KillSwitchCache,
  CreateKillSwitchDto,
  DeactivateKillSwitchDto,
} from '../entities/kill-switch.entity';
import { ConnectionManagerService, ConnectionEvent } from './connection-manager.service';

// Cache local en mémoire (simuler SQLite)
const killSwitchCache = new Map<number, KillSwitchCache>();

@Injectable()
export class KillSwitchService {
  private readonly logger = new Logger(KillSwitchService.name);
  private readonly secret: string;

  constructor(
    @InjectRepository(KillSwitch)
    private killSwitchRepository: Repository<KillSwitch>,
    private configService: ConfigService,
    private connectionManager: ConnectionManagerService,
    private eventEmitter: EventEmitter2,
  ) {
    this.secret = this.configService.get<string>('JWT_SECRET') || 'default-secret';

    // Vérifier le kill-switch à chaque reconnexion
    this.eventEmitter.on(ConnectionEvent.RECOVERED, async () => {
      await this.syncAllKillSwitches();
    });
  }

  /**
   * Active un kill-switch pour une structure
   */
  async activate(dto: CreateKillSwitchDto): Promise<KillSwitch> {
    // Désactiver les kill-switches précédents
    await this.killSwitchRepository.update(
      { tenantId: dto.tenantId, isActive: true },
      { isActive: false, deactivatedAt: new Date() },
    );

    // Créer le nouveau kill-switch
    const killSwitch = this.killSwitchRepository.create({
      ...dto,
      isActive: true,
      activatedAt: new Date(),
      signature: '', // Calculé ci-dessous
    });

    killSwitch.signature = this.calculateSignature(killSwitch);

    const saved = await this.killSwitchRepository.save(killSwitch);

    // Mettre à jour le cache local
    this.updateLocalCache(saved);

    this.logger.warn(
      `⛔ Kill-switch ACTIVATED for tenant ${dto.tenantId}: ${dto.reason} (${dto.level})`
    );

    return saved;
  }

  /**
   * Désactive un kill-switch
   */
  async deactivate(dto: DeactivateKillSwitchDto): Promise<KillSwitch | null> {
    const killSwitch = await this.killSwitchRepository.findOne({
      where: { tenantId: dto.tenantId, isActive: true },
    });

    if (!killSwitch) {
      return null;
    }

    killSwitch.isActive = false;
    killSwitch.deactivatedAt = new Date();
    killSwitch.deactivatedBy = dto.deactivatedBy;
    if (dto.note) {
      killSwitch.internalNote = 
        (killSwitch.internalNote || '') + `\n[Deactivated] ${dto.note}`;
    }

    const saved = await this.killSwitchRepository.save(killSwitch);

    // Supprimer du cache local
    killSwitchCache.delete(dto.tenantId);

    this.logger.log(`✅ Kill-switch DEACTIVATED for tenant ${dto.tenantId}`);

    return saved;
  }

  /**
   * Vérifie si un kill-switch est actif pour un tenant
   */
  async isBlocked(tenantId: number): Promise<{
    blocked: boolean;
    level?: KillSwitchLevel;
    reason?: KillSwitchReason;
    message?: string;
  }> {
    const isOnline = this.connectionManager.isConnected();

    if (isOnline) {
      // Vérifier depuis la DB et mettre à jour le cache
      return await this.checkFromDatabase(tenantId);
    } else {
      // Vérifier depuis le cache local
      return this.checkFromCache(tenantId);
    }
  }

  /**
   * Vérifie le blocage et lance une exception si bloqué
   */
  async enforceKillSwitch(tenantId: number): Promise<void> {
    const status = await this.isBlocked(tenantId);

    if (status.blocked) {
      const message = status.message || this.getDefaultMessage(status.level!);
      
      this.logger.warn(
        `⛔ Access blocked for tenant ${tenantId}: ${status.reason}`
      );

      throw new ForbiddenException(message);
    }
  }

  /**
   * Vérifie depuis la base de données
   */
  private async checkFromDatabase(tenantId: number): Promise<{
    blocked: boolean;
    level?: KillSwitchLevel;
    reason?: KillSwitchReason;
    message?: string;
  }> {
    try {
      const killSwitch = await this.killSwitchRepository.findOne({
        where: { tenantId, isActive: true },
      });

      if (!killSwitch) {
        // Pas de kill-switch actif, supprimer du cache
        killSwitchCache.delete(tenantId);
        return { blocked: false };
      }

      // Vérifier l'expiration
      if (killSwitch.expiresAt && new Date() > killSwitch.expiresAt) {
        // Kill-switch expiré, le désactiver
        await this.deactivate({
          tenantId,
          deactivatedBy: 0, // Système
          note: 'Auto-expired',
        });
        return { blocked: false };
      }

      // Mettre à jour le cache local
      this.updateLocalCache(killSwitch);

      return {
        blocked: true,
        level: killSwitch.level,
        reason: killSwitch.reason,
        message: killSwitch.message,
      };
    } catch (error) {
      this.logger.error(`Failed to check kill-switch from DB:`, error);
      // En cas d'erreur, vérifier le cache
      return this.checkFromCache(tenantId);
    }
  }

  /**
   * Vérifie depuis le cache local
   */
  private checkFromCache(tenantId: number): {
    blocked: boolean;
    level?: KillSwitchLevel;
    reason?: KillSwitchReason;
    message?: string;
  } {
    const cached = killSwitchCache.get(tenantId);

    if (!cached) {
      return { blocked: false };
    }

    // Vérifier la signature
    if (!this.verifySignature(cached)) {
      this.logger.error(
        `⚠️ Kill-switch cache signature invalid for tenant ${tenantId}`
      );
      killSwitchCache.delete(tenantId);
      return { blocked: false };
    }

    // Vérifier l'expiration
    if (cached.expiresAt && Date.now() > cached.expiresAt) {
      killSwitchCache.delete(tenantId);
      return { blocked: false };
    }

    // Vérifier que le kill-switch est toujours actif
    if (!cached.isActive) {
      killSwitchCache.delete(tenantId);
      return { blocked: false };
    }

    return {
      blocked: true,
      level: cached.level,
      reason: cached.reason,
      message: cached.message,
    };
  }

  /**
   * Met à jour le cache local
   */
  private updateLocalCache(killSwitch: KillSwitch): void {
    const cache: KillSwitchCache = {
      tenantId: killSwitch.tenantId,
      isActive: killSwitch.isActive,
      level: killSwitch.level,
      reason: killSwitch.reason,
      message: killSwitch.message,
      expiresAt: killSwitch.expiresAt?.getTime(),
      cachedAt: Date.now(),
      signature: '', // Calculé ci-dessous
    };

    cache.signature = this.calculateCacheSignature(cache);
    killSwitchCache.set(killSwitch.tenantId, cache);
  }

  /**
   * Synchronise tous les kill-switches depuis la DB
   */
  async syncAllKillSwitches(): Promise<void> {
    try {
      const activeKillSwitches = await this.killSwitchRepository.find({
        where: { isActive: true },
      });

      // Vider le cache et repeupler
      killSwitchCache.clear();

      for (const ks of activeKillSwitches) {
        // Vérifier l'expiration
        if (ks.expiresAt && new Date() > ks.expiresAt) {
          await this.deactivate({
            tenantId: ks.tenantId,
            deactivatedBy: 0,
            note: 'Auto-expired during sync',
          });
          continue;
        }

        this.updateLocalCache(ks);
      }

      this.logger.log(
        `Kill-switch sync complete: ${killSwitchCache.size} active switches`
      );
    } catch (error) {
      this.logger.error('Failed to sync kill-switches:', error);
    }
  }

  /**
   * Calcule la signature d'un kill-switch
   */
  private calculateSignature(killSwitch: KillSwitch): string {
    const data = JSON.stringify({
      tenantId: killSwitch.tenantId,
      level: killSwitch.level,
      reason: killSwitch.reason,
      activatedAt: killSwitch.activatedAt.getTime(),
      expiresAt: killSwitch.expiresAt?.getTime(),
    });

    return crypto
      .createHmac('sha256', this.secret)
      .update(data)
      .digest('hex');
  }

  /**
   * Calcule la signature du cache
   */
  private calculateCacheSignature(cache: Omit<KillSwitchCache, 'signature'>): string {
    const data = JSON.stringify({
      tenantId: cache.tenantId,
      isActive: cache.isActive,
      level: cache.level,
      reason: cache.reason,
      expiresAt: cache.expiresAt,
      cachedAt: cache.cachedAt,
    });

    return crypto
      .createHmac('sha256', this.secret)
      .update(data)
      .digest('hex');
  }

  /**
   * Vérifie la signature du cache
   */
  private verifySignature(cache: KillSwitchCache): boolean {
    const { signature, ...rest } = cache;
    const expectedSignature = this.calculateCacheSignature(rest);

    try {
      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      );
    } catch {
      return false;
    }
  }

  /**
   * Retourne le message par défaut selon le niveau
   */
  private getDefaultMessage(level: KillSwitchLevel): string {
    switch (level) {
      case KillSwitchLevel.WARNING:
        return 'Un avertissement a été émis pour votre structure. Veuillez contacter le support.';
      case KillSwitchLevel.WRITE_BLOCK:
        return 'Les nouvelles créations sont temporairement désactivées. Veuillez contacter le support.';
      case KillSwitchLevel.MODIFY_BLOCK:
        return 'Les modifications sont temporairement désactivées. Veuillez contacter le support.';
      case KillSwitchLevel.READ_ONLY:
        return 'Votre accès est limité à la lecture seule. Veuillez contacter le support.';
      case KillSwitchLevel.FULL_BLOCK:
        return "L'accès à votre structure est temporairement bloqué. Veuillez contacter le support.";
      default:
        return 'Accès bloqué. Veuillez contacter le support.';
    }
  }

  /**
   * Récupère l'historique des kill-switches pour un tenant
   */
  async getHistory(tenantId: number): Promise<KillSwitch[]> {
    return this.killSwitchRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Récupère le cache local (pour debug)
   */
  getLocalCache(): Map<number, KillSwitchCache> {
    return killSwitchCache;
  }
}

