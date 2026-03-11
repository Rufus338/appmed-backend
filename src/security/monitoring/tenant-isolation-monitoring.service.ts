// ✅ LONG TERME #3: Service de monitoring pour alertes sur tentatives d'accès cross-tenant
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { AuditLog } from '../../audit/audit.entity';

export interface TenantViolationAlert {
  id: string;
  userId: number;
  membershipId?: string;
  violationType: 'TENANT_ISOLATION';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  message: string;
  attemptedResourceId?: string | number;
  attemptedResourceType?: string;
  expectedTenantId: number;
  actualTenantId?: number;
  ipAddress?: string;
  userAgent?: string;
  endpoint?: string;
  method?: string;
  timestamp: Date;
  count: number; // Nombre de violations similaires dans la fenêtre de temps
}

export interface MonitoringConfig {
  alertThreshold: {
    low: number; // Nombre de violations LOW avant alerte
    medium: number;
    high: number;
    critical: number;
  };
  timeWindowMinutes: number; // Fenêtre de temps pour agréger les violations
  enableEmailAlerts: boolean;
  enableSlackAlerts: boolean;
  enableWebhookAlerts: boolean;
  alertRecipients?: string[];
}

@Injectable()
export class TenantIsolationMonitoringService {
  private readonly logger = new Logger(TenantIsolationMonitoringService.name);
  private readonly config: MonitoringConfig;

  constructor(
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {
    this.config = {
      alertThreshold: {
        low: this.configService.get<number>('MONITORING_TENANT_ALERT_LOW', 50),
        medium: this.configService.get<number>('MONITORING_TENANT_ALERT_MEDIUM', 20),
        high: this.configService.get<number>('MONITORING_TENANT_ALERT_HIGH', 5),
        critical: this.configService.get<number>('MONITORING_TENANT_ALERT_CRITICAL', 1),
      },
      timeWindowMinutes: this.configService.get<number>('MONITORING_TENANT_TIME_WINDOW', 15),
      enableEmailAlerts: this.configService.get<boolean>('MONITORING_TENANT_EMAIL', false),
      enableSlackAlerts: this.configService.get<boolean>('MONITORING_TENANT_SLACK', false),
      enableWebhookAlerts: this.configService.get<boolean>('MONITORING_TENANT_WEBHOOK', false),
      alertRecipients: this.configService.get<string[]>('MONITORING_TENANT_RECIPIENTS', []),
    };
  }

  /**
   * Analyse les violations d'isolation tenant et génère des alertes si nécessaire
   */
  async analyzeViolations(timeWindowMinutes?: number): Promise<TenantViolationAlert[]> {
    const window = timeWindowMinutes || this.config.timeWindowMinutes;
    const since = new Date(Date.now() - window * 60 * 1000);

    // Récupérer toutes les violations de sécurité liées à l'isolation tenant
    const violations = await this.auditLogRepository.find({
      where: {
        action: AuditAction.SECURITY_VIOLATION,
        resourceType: AuditResourceType.SECURITY,
        createdAt: LessThan(new Date()), // Toutes depuis 'since'
      },
      order: {
        createdAt: 'DESC',
      },
    });

    // Filtrer les violations d'isolation tenant
    const tenantViolations = violations.filter(
      (v) => v.metadata?.violationType === 'TENANT_ISOLATION' && new Date(v.createdAt) >= since,
    );

    // Grouper par utilisateur et ressource
    const grouped = this.groupViolations(tenantViolations);

    // Générer des alertes
    const alerts: TenantViolationAlert[] = [];

    for (const group of grouped) {
      if (!group.violations || group.violations.length === 0) continue;
      const firstViolation = group.violations[0];
      if (!firstViolation) continue;
      const severity = this.calculateSeverity(group.count, firstViolation);
      const threshold = this.config.alertThreshold[severity.toLowerCase() as keyof typeof this.config.alertThreshold];

      if (group.count >= threshold) {
        const alert = this.createAlert(group, severity);
        alerts.push(alert);

        // Envoyer l'alerte
        await this.sendAlert(alert);
      }
    }

    return alerts;
  }

  /**
   * Groupe les violations par utilisateur, ressource et IP
   */
  private groupViolations(violations: AuditLog[]): Array<{
    userId: number;
    membershipId?: string;
    resourceId?: string | number;
    resourceType?: string;
    ipAddress?: string;
    violations: AuditLog[];
    count: number;
  }> {
    const groups = new Map<string, AuditLog[]>();

    for (const violation of violations) {
      const key = `${violation.userId || 'unknown'}-${violation.membershipId || 'none'}-${violation.resourceId || 'none'}-${violation.ipAddress || 'unknown'}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(violation);
    }

    return Array.from(groups.entries()).map(([key, violations]) => {
      const first = violations[0];
      if (!first) {
        return {
          userId: 0,
          membershipId: undefined,
          resourceId: undefined,
          resourceType: undefined,
          ipAddress: undefined,
          violations: [],
          count: 0,
        };
      }
      return {
        userId: first.userId || 0,
        membershipId: first.membershipId || undefined,
        resourceId: first.resourceId || undefined,
        resourceType: first.metadata?.attemptedResourceType as string | undefined,
        ipAddress: first.ipAddress || undefined,
        violations,
        count: violations.length,
      };
    });
  }

  /**
   * Calcule la sévérité basée sur le nombre de violations et le contexte
   */
  private calculateSeverity(count: number, violation: AuditLog): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    // CRITICAL: Tentative d'accès à des données sensibles (dossiers médicaux, actes chirurgicaux)
    const sensitiveResources = ['DOSSIER_MEDICAL', 'ACTE_CHIRURGICAL', 'PATIENT'];
    if (sensitiveResources.includes(violation.metadata?.attemptedResourceType as string)) {
      if (count >= 3) return 'CRITICAL';
      if (count >= 1) return 'HIGH';
    }

    // HIGH: Plus de 10 violations dans la fenêtre de temps
    if (count >= 10) return 'HIGH';

    // MEDIUM: Entre 5 et 10 violations
    if (count >= 5) return 'MEDIUM';

    // LOW: Moins de 5 violations
    return 'LOW';
  }

  /**
   * Crée une alerte à partir d'un groupe de violations
   */
  private createAlert(
    group: {
      userId: number;
      membershipId?: string;
      resourceId?: string | number;
      resourceType?: string;
      ipAddress?: string;
      violations: AuditLog[];
      count: number;
    },
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  ): TenantViolationAlert {
    const first = group.violations[0];
    const metadata = first?.metadata || {};

    return {
      id: `alert-${Date.now()}-${group.userId}`,
      userId: group.userId,
      membershipId: group.membershipId,
      violationType: 'TENANT_ISOLATION',
      severity,
      message: `Tentative d'accès cross-tenant détectée: ${group.count} violation(s) dans les dernières ${this.config.timeWindowMinutes} minutes`,
      attemptedResourceId: group.resourceId,
      attemptedResourceType: group.resourceType,
      expectedTenantId: metadata.expectedTenantId as number,
      actualTenantId: metadata.actualTenantId as number,
      ipAddress: group.ipAddress,
      userAgent: first?.userAgent || undefined,
      endpoint: first?.endpoint || undefined,
      method: first?.httpMethod || undefined,
      timestamp: new Date(),
      count: group.count,
    };
  }

  /**
   * Envoie une alerte via les canaux configurés
   */
  private async sendAlert(alert: TenantViolationAlert): Promise<void> {
    this.logger.warn(
      `🚨 ALERTE ISOLATION TENANT [${alert.severity}]: ${alert.message} - UserId: ${alert.userId}, IP: ${alert.ipAddress}, Count: ${alert.count}`,
    );

    // Log dans l'audit
    await this.auditService.logAsync({
      userId: alert.userId,
      membershipId: alert.membershipId,
      action: AuditAction.SECURITY_VIOLATION,
      resourceType: AuditResourceType.SECURITY,
      resourceId: alert.attemptedResourceId,
      endpoint: alert.endpoint || 'monitoring',
      httpMethod: alert.method || 'MONITORING',
      ipAddress: alert.ipAddress,
      userAgent: alert.userAgent,
      success: false,
      errorMessage: `ALERT: ${alert.message}`,
      metadata: {
        alertId: alert.id,
        alertSeverity: alert.severity,
        violationCount: alert.count,
        expectedTenantId: alert.expectedTenantId,
        actualTenantId: alert.actualTenantId,
      },
      containsSensitiveData: false,
      dataClassification: 'INTERNAL',
    });

    // Envoyer via email (si configuré)
    if (this.config.enableEmailAlerts && this.config.alertRecipients) {
      await this.sendEmailAlert(alert);
    }

    // Envoyer via Slack (si configuré)
    if (this.config.enableSlackAlerts) {
      await this.sendSlackAlert(alert);
    }

    // Envoyer via webhook (si configuré)
    if (this.config.enableWebhookAlerts) {
      await this.sendWebhookAlert(alert);
    }
  }

  /**
   * Envoie une alerte par email
   */
  private async sendEmailAlert(alert: TenantViolationAlert): Promise<void> {
    // TODO: Implémenter l'envoi d'email via EmailModule
    this.logger.log(`📧 Email alert would be sent for alert ${alert.id}`);
  }

  /**
   * Envoie une alerte via Slack
   */
  private async sendSlackAlert(alert: TenantViolationAlert): Promise<void> {
    // TODO: Implémenter l'envoi Slack
    this.logger.log(`💬 Slack alert would be sent for alert ${alert.id}`);
  }

  /**
   * Envoie une alerte via webhook
   */
  private async sendWebhookAlert(alert: TenantViolationAlert): Promise<void> {
    const webhookUrl = this.configService.get<string>('MONITORING_TENANT_WEBHOOK_URL');
    if (!webhookUrl) {
      return;
    }

    try {
      // TODO: Implémenter l'envoi webhook
      this.logger.log(`🔗 Webhook alert would be sent to ${webhookUrl} for alert ${alert.id}`);
    } catch (error) {
      this.logger.error(`Erreur lors de l'envoi du webhook: ${error}`);
    }
  }

  /**
   * Récupère les statistiques de violations pour un utilisateur
   */
  async getViolationStats(userId: number, hours: number = 24): Promise<{
    total: number;
    bySeverity: Record<string, number>;
    byResourceType: Record<string, number>;
    recentViolations: AuditLog[];
  }> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const violations = await this.auditLogRepository.find({
      where: {
        userId,
        action: AuditAction.SECURITY_VIOLATION,
        resourceType: AuditResourceType.SECURITY,
        createdAt: LessThan(new Date()), // Toutes depuis 'since'
      },
      order: {
        createdAt: 'DESC',
      },
    });

    const filtered = violations.filter(
      (v) => v.metadata?.violationType === 'TENANT_ISOLATION' && new Date(v.createdAt) >= since,
    );

    const bySeverity: Record<string, number> = {};
    const byResourceType: Record<string, number> = {};

    for (const violation of filtered) {
      const severity = violation.metadata?.severity as string || 'UNKNOWN';
      bySeverity[severity] = (bySeverity[severity] || 0) + 1;

      const resourceType = violation.metadata?.attemptedResourceType as string || 'UNKNOWN';
      byResourceType[resourceType] = (byResourceType[resourceType] || 0) + 1;
    }

    return {
      total: filtered.length,
      bySeverity,
      byResourceType,
      recentViolations: filtered.slice(0, 10),
    };
  }
}

