import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../audit/audit.entity';

export interface AuditEvent {
  userId?: number;
  staffId?: number;
  action: string;
  resource: string;
  resourceId?: number;
  ip: string;
  userAgent: string;
  success: boolean;
  details?: Record<string, any>;
  error?: string;
}

@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  /**
   * Enregistre un événement d'audit de sécurité
   */
  async logSecurityEvent(event: AuditEvent): Promise<void> {
    try {
      const auditEntryData: any = {
        action: event.action as any,
        resourceType: event.resource as any,
        ipAddress: event.ip,
        userAgent: event.userAgent,
        success: event.success,
        endpoint: event.resource,
        httpMethod: 'GET',
        createdAt: new Date(),
      };

      if (event.userId) {
        auditEntryData.userId = event.userId;
      }
      if (event.staffId) {
        auditEntryData.staffId = event.staffId;
      }
      if (event.resourceId) {
        auditEntryData.resourceId = event.resourceId;
      }
      if (event.error) {
        auditEntryData.errorMessage = event.error;
      }
      if (event.details) {
        auditEntryData.metadata = event.details;
      }

      const auditEntry = this.auditRepository.create(auditEntryData);

      await this.auditRepository.save(auditEntry);

      // Log critique pour les échecs de sécurité
      if (!event.success) {
        this.logger.warn(`🔒 ÉCHEC SÉCURITÉ: ${event.action} - ${event.resource} - IP: ${event.ip} - Erreur: ${event.error}`);
      }
    } catch (error) {
      this.logger.error('Erreur lors de l\'enregistrement de l\'audit', error);
    }
  }

  /**
   * Détecte les anomalies de sécurité
   */
  async detectAnomalies(userId?: number, staffId?: number): Promise<{
    isAnomaly: boolean;
    reason?: string;
    recentAttempts: number;
  }> {
    const timeWindow = new Date(Date.now() - 15 * 60 * 1000); // 15 minutes
    const identifier = userId || staffId;

    if (!identifier) {
      return { isAnomaly: false, recentAttempts: 0 };
    }

    const whereCondition: any = {
      success: false,
      createdAt: { $gt: timeWindow } as any,
    };

    if (userId) {
      whereCondition.userId = userId;
    }
    if (staffId) {
      whereCondition.staffId = staffId;
    }

    const recentAttempts = await this.auditRepository.count({
      where: whereCondition,
    });

    const isAnomaly = recentAttempts > 5;
    const reason = isAnomaly ? `Trop d'échecs récents: ${recentAttempts} en 15 minutes` : undefined;

    if (isAnomaly) {
      this.logger.warn(`🚨 ANOMALIE DÉTECTÉE: ${identifier} - ${reason}`);
    }

    const response: any = {
      isAnomaly,
      recentAttempts,
    };

    if (reason) {
      response.reason = reason;
    }

    return response;
  }

  /**
   * Enregistre les tentatives de connexion
   */
  async logLoginAttempt(
    identifier: string,
    userId: number | undefined,
    staffId: number | undefined,
    ip: string,
    userAgent: string,
    success: boolean,
    error?: string,
  ): Promise<void> {
    const eventData: any = {
      action: 'LOGIN_ATTEMPT',
      resource: 'AUTH',
      ip,
      userAgent,
      success,
      details: { identifier },
    };

    if (userId) {
      eventData.userId = userId;
    }
    if (staffId) {
      eventData.staffId = staffId;
    }
    if (error) {
      eventData.error = error;
    }

    await this.logSecurityEvent(eventData);
  }

  /**
   * Enregistre les accès aux ressources sensibles
   */
  async logSensitiveAccess(
    userId: number,
    staffId: number,
    resource: string,
    resourceId: number,
    ip: string,
    userAgent: string,
    success: boolean,
  ): Promise<void> {
    await this.logSecurityEvent({
      userId,
      staffId,
      action: 'SENSITIVE_ACCESS',
      resource,
      resourceId,
      ip,
      userAgent,
      success,
      details: { resourceType: resource, resourceId },
    });
  }

  /**
   * Enregistre les modifications de données sensibles
   */
  async logDataModification(
    userId: number,
    staffId: number,
    resource: string,
    resourceId: number,
    modificationType: 'CREATE' | 'UPDATE' | 'DELETE',
    ip: string,
    userAgent: string,
    success: boolean,
    details?: Record<string, any>,
  ): Promise<void> {
    await this.logSecurityEvent({
      userId,
      staffId,
      action: `DATA_${modificationType}`,
      resource,
      resourceId,
      ip,
      userAgent,
      success,
      details: { modificationType, ...details },
    });
  }
} 