// 📁 src/offline/services/medical-audit.service.ts
// Service de journal médico-légal avec chaînage cryptographique

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Request } from 'express';

import {
  MedicalAuditLog,
  MedicalAuditAction,
  CreateMedicalAuditLogDto,
} from '../entities/medical-audit-log.entity';
import { TrustLevel } from '../enums/trust-level.enum';
import { AuthContextOffline } from '../interfaces/jwt-payload-offline.interface';

@Injectable()
export class MedicalAuditService {
  private readonly logger = new Logger(MedicalAuditService.name);
  private readonly secret: string;
  private readonly GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

  constructor(
    @InjectRepository(MedicalAuditLog)
    private auditRepository: Repository<MedicalAuditLog>,
    private configService: ConfigService,
  ) {
    this.secret = this.configService.get<string>('JWT_SECRET') || 'default-secret';
  }

  /**
   * Enregistre une action dans le journal médico-légal
   */
  async log(dto: CreateMedicalAuditLogDto): Promise<MedicalAuditLog> {
    try {
      // Récupérer le dernier hash et index
      const lastEntry = await this.getLastEntry(dto.tenantId);
      const chainIndex = lastEntry ? lastEntry.chainIndex + 1 : 0;
      const previousHash = lastEntry ? lastEntry.hash : this.GENESIS_HASH;

      // Créer l'entrée
      const entry = this.auditRepository.create({
        ...dto,
        syncId: crypto.randomUUID(),
        timestamp: Date.now(),
        chainIndex,
        previousHash,
        syncStatus: dto.isOnline ? 'synced' : 'pending',
        syncAttempts: 0,
        hash: '', // Calculé ci-dessous
      });

      // Calculer le hash
      entry.hash = this.calculateHash(entry, previousHash);

      // Sauvegarder
      const saved = await this.auditRepository.save(entry);
      
      this.logger.debug(
        `Audit log: ${dto.action} on ${dto.entityType}:${dto.entityId} by ${dto.actorEmail}`
      );

      return saved;
    } catch (error) {
      this.logger.error('Failed to create audit log:', error);
      throw error;
    }
  }

  /**
   * Enregistre une action depuis une requête HTTP
   */
  async logFromRequest(
    request: Request,
    action: MedicalAuditAction,
    entityType: string,
    entityId?: string,
    options?: {
      description?: string;
      oldData?: Record<string, any>;
      newData?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<MedicalAuditLog> {
    const authContext = (request as any).authContext as AuthContextOffline | undefined;
    const staff = (request as any).staff;
    const user = (request as any).user;

    if (!staff || !user) {
      throw new Error('Cannot log: missing authentication context');
    }

    return this.log({
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      actorName: staff.displayName,
      action,
      entityType,
      entityId,
      tenantId: user.userId,
      trustLevel: authContext?.trustLevel || TrustLevel.FULL,
      isOnline: authContext?.isOnline ?? true,
      isEmergency: authContext?.isEmergencyMode || false,
      offlineDurationMs: authContext?.offlineDurationMs,
      description: options?.description,
      oldData: options?.oldData,
      newData: options?.newData,
      metadata: options?.metadata,
      deviceIdHash: authContext?.payload?.deviceId,
      ipHash: this.hashIp(request),
      userAgent: request.headers['user-agent'],
    });
  }

  /**
   * Vérifie l'intégrité de toute la chaîne d'audit pour un tenant
   */
  async verifyChainIntegrity(tenantId: number): Promise<{
    valid: boolean;
    totalEntries: number;
    brokenAt?: number;
    error?: string;
  }> {
    const entries = await this.auditRepository.find({
      where: { tenantId },
      order: { chainIndex: 'ASC' },
    });

    if (entries.length === 0) {
      return { valid: true, totalEntries: 0 };
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];

      // S'assurer que l'entrée existe
      if (!entry) {
        continue;
      }

      // Vérifier le hash de l'entrée
      const expectedHash = this.calculateHash(entry, entry.previousHash);
      if (entry.hash !== expectedHash) {
        this.logger.error(
          `Chain integrity broken at index ${entry.chainIndex}: hash mismatch`
        );
        return {
          valid: false,
          totalEntries: entries.length,
          brokenAt: entry.chainIndex as unknown as number,
          error: `Entry ${entry.id} has invalid hash`,
        };
      }

      // Vérifier le chaînage
      if (i > 0) {
        const previousEntry = entries[i - 1];
        if (previousEntry && entry.previousHash !== previousEntry.hash) {
          this.logger.error(
            `Chain integrity broken at index ${entry.chainIndex}: previousHash mismatch`
          );
          return {
            valid: false,
            totalEntries: entries.length,
            brokenAt: entry.chainIndex as unknown as number,
            error: `Entry ${entry.id} has wrong previousHash`,
          };
        }
      } else {
        // Première entrée doit avoir le genesis hash
        if (entry.previousHash !== this.GENESIS_HASH) {
          return {
            valid: false,
            totalEntries: entries.length,
            brokenAt: 0,
            error: 'First entry should have genesis hash',
          };
        }
      }
    }

    return { valid: true, totalEntries: entries.length };
  }

  /**
   * Récupère l'historique d'audit pour une entité
   */
  async getEntityHistory(
    tenantId: number,
    entityType: string,
    entityId: string,
  ): Promise<MedicalAuditLog[]> {
    return this.auditRepository.find({
      where: { tenantId, entityType, entityId },
      order: { timestamp: 'DESC' },
    });
  }

  /**
   * Récupère l'historique d'audit pour un acteur
   */
  async getActorHistory(
    tenantId: number,
    actorId: number,
    options?: { limit?: number; offset?: number },
  ): Promise<MedicalAuditLog[]> {
    return this.auditRepository.find({
      where: { tenantId, actorId },
      order: { timestamp: 'DESC' },
      take: options?.limit || 100,
      skip: options?.offset || 0,
    });
  }

  /**
   * Récupère les entrées non synchronisées
   */
  async getPendingSyncEntries(tenantId: number): Promise<MedicalAuditLog[]> {
    return this.auditRepository.find({
      where: { tenantId, syncStatus: 'pending' },
      order: { chainIndex: 'ASC' },
    });
  }

  /**
   * Marque des entrées comme synchronisées
   */
  async markAsSynced(ids: string[]): Promise<void> {
    await this.auditRepository.update(
      { id: undefined } as any, // TypeORM quirk
      { syncStatus: 'synced' },
    );
    // TODO: Utiliser les IDs correctement
    for (const id of ids) {
      await this.auditRepository.update({ id }, { syncStatus: 'synced' });
    }
  }

  /**
   * Récupère la dernière entrée d'audit pour un tenant
   */
  private async getLastEntry(tenantId: number): Promise<MedicalAuditLog | null> {
    return this.auditRepository.findOne({
      where: { tenantId },
      order: { chainIndex: 'DESC' },
    });
  }

  /**
   * Calcule le hash d'une entrée d'audit
   */
  private calculateHash(entry: MedicalAuditLog, previousHash: string): string {
    const dataToHash = {
      previousHash,
      syncId: entry.syncId,
      actorId: entry.actorId,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      tenantId: entry.tenantId,
      trustLevel: entry.trustLevel,
      isOnline: entry.isOnline,
      isEmergency: entry.isEmergency,
      timestamp: entry.timestamp,
      chainIndex: entry.chainIndex,
      oldData: entry.oldData,
      newData: entry.newData,
    };

    return crypto
      .createHmac('sha256', this.secret)
      .update(JSON.stringify(dataToHash))
      .digest('hex');
  }

  /**
   * Hash l'adresse IP
   */
  private hashIp(request: Request): string {
    const ip = this.getClientIp(request);
    return crypto
      .createHash('sha256')
      .update(ip + this.secret)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * Récupère l'IP du client
   */
  private getClientIp(request: Request): string {
    const forwardedFor = request.headers['x-forwarded-for'];
    if (forwardedFor) {
      const ips = Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor.split(',')[0];
      return ips?.trim() ?? 'unknown';
    }
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }

  /**
   * Génère un rapport d'audit pour une période
   */
  async generateReport(
    tenantId: number,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    totalActions: number;
    byAction: Record<string, number>;
    byActor: Record<string, number>;
    byTrustLevel: Record<string, number>;
    offlineActions: number;
    emergencyActions: number;
    chainIntegrity: boolean;
  }> {
    const entries = await this.auditRepository
      .createQueryBuilder('audit')
      .where('audit.tenantId = :tenantId', { tenantId })
      .andWhere('audit.timestamp >= :startTs', { startTs: startDate.getTime() })
      .andWhere('audit.timestamp <= :endTs', { endTs: endDate.getTime() })
      .getMany();

    const byAction: Record<string, number> = {};
    const byActor: Record<string, number> = {};
    const byTrustLevel: Record<string, number> = {};
    let offlineActions = 0;
    let emergencyActions = 0;

    for (const entry of entries) {
      byAction[entry.action] = (byAction[entry.action] || 0) + 1;
      byActor[entry.actorEmail] = (byActor[entry.actorEmail] || 0) + 1;
      byTrustLevel[entry.trustLevel] = (byTrustLevel[entry.trustLevel] || 0) + 1;
      if (!entry.isOnline) offlineActions++;
      if (entry.isEmergency) emergencyActions++;
    }

    const integrity = await this.verifyChainIntegrity(tenantId);

    return {
      totalActions: entries.length,
      byAction,
      byActor,
      byTrustLevel,
      offlineActions,
      emergencyActions,
      chainIntegrity: integrity.valid,
    };
  }
}

