// src/clinical-context/services/clinical-context-safety.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClinicalAlert } from '../entities/clinical-alert.entity';

export type MedicoLegalPriority = 'normal' | 'high' | 'critical';

export interface SafeAlert extends ClinicalAlert {
  requiresAcknowledgement: boolean;
  medicoLegalPriority: MedicoLegalPriority;
  acknowledgementRequiredAt?: Date;
  acknowledgmentId?: string;
}

/**
 * CLINICAL SAFETY ENGINE
 * ======================
 * Manages critical clinical alerts with medico-legal tracking.
 *
 * Alert Escalation Rules:
 * - CRITICAL alerts: Non-dismissible, requires acknowledgement, visible offline
 * - HIGH alerts: Dismissible, but marked in audit trail
 * - NORMAL alerts: Standard behavior
 *
 * Critical Alert Categories:
 * - Severe allergies (penicillin, latex, etc.)
 * - Hypotension (< 90/60)
 * - SPO2 critical (< 92%)
 * - Severe fever (> 39.5°C)
 * - Drug interactions
 * - Recent surgeries/contraindications
 *
 * IMPORTANT: Critical alerts are ALWAYS visible, never blocked
 */
@Injectable()
export class ClinicalContextSafetyService {
  private readonly logger = new Logger(ClinicalContextSafetyService.name);

  // Critical alert configurations (hardcoded for safety)
  private readonly CRITICAL_ALLERGY_KEYWORDS = [
    'penicilline',
    'latex',
    'contrast iodé',
    'anesthésiques',
    'nitroglycérine',
  ];

  private readonly CRITICAL_THRESHOLDS = {
    systolicBP: 90, // Critical hypotension
    diastolicBP: 60,
    spo2: 92, // SpO2 < 92%
    temperature: 39.5, // Severe fever
    glucose: 60, // Severe hypoglycemia
  };

  constructor(
    @InjectRepository(ClinicalAlert)
    private readonly alertRepository: Repository<ClinicalAlert>,
  ) {}

  /**
   * Enriches alerts with safety metadata
   */
  async enrichAlertsWithSafety(alerts: ClinicalAlert[]): Promise<SafeAlert[]> {
    return alerts.map((alert) => ({
      ...alert,
      requiresAcknowledgement: this.determineCriticalityRequiresAck(alert),
      medicoLegalPriority: this.determineMedicoLegalPriority(alert),
      acknowledgementRequiredAt: this.determineCriticalityRequiresAck(alert)
        ? new Date()
        : undefined,
    }));
  }

  /**
   * Filters alerts by medico-legal priority
   */
  filterAlertsByPriority(
    alerts: SafeAlert[],
    priority: MedicoLegalPriority,
  ): SafeAlert[] {
    return alerts.filter((a) => a.medicoLegalPriority === priority);
  }

  /**
   * Determines if an alert requires acknowledgement
   */
  private determineCriticalityRequiresAck(alert: ClinicalAlert): boolean {
    if (!alert.label) return false;

    const label = alert.label.toLowerCase();

    // Check for critical allergy keywords
    if (this.CRITICAL_ALLERGY_KEYWORDS.some((kw) => label.includes(kw))) {
      return true;
    }

    // Check for critical vital signs patterns
    if (
      label.includes('hypotension') ||
      label.includes('spo2 critique') ||
      label.includes('température critique') ||
      label.includes('hypoglycémie') ||
      label.includes('interaction médicamenteuse')
    ) {
      return true;
    }

    // Check for post-surgical contraindications
    if (
      label.includes('post-chirurgical') ||
      label.includes('contraindication')
    ) {
      return true;
    }

    return false;
  }

  /**
   * Determines medico-legal priority
   */
  private determineMedicoLegalPriority(
    alert: ClinicalAlert,
  ): MedicoLegalPriority {
    if (this.determineCriticalityRequiresAck(alert)) {
      return 'critical';
    }

    // High priority: Known complications, recent changes
    if (
      alert.label?.includes('récent') ||
      alert.label?.includes('complication')
    ) {
      return 'high';
    }

    return 'normal';
  }

  /**
   * Checks if vital sign triggers critical alert
   */
  checkVitalSignCritical(
    vitalType: string,
    value: number,
  ): { isCritical: boolean; alertLabel?: string } {
    switch (vitalType.toLowerCase()) {
      case 'systolic_bp':
        if (value < this.CRITICAL_THRESHOLDS.systolicBP) {
          return {
            isCritical: true,
            alertLabel: `Hypotension critique (${value} mmHg)`,
          };
        }
        break;

      case 'spo2':
        if (value < this.CRITICAL_THRESHOLDS.spo2) {
          return {
            isCritical: true,
            alertLabel: `SPO2 critique (${value}%)`,
          };
        }
        break;

      case 'temperature':
        if (value > this.CRITICAL_THRESHOLDS.temperature) {
          return {
            isCritical: true,
            alertLabel: `Fièvre sévère (${value}°C)`,
          };
        }
        break;

      case 'glucose':
        if (value < this.CRITICAL_THRESHOLDS.glucose) {
          return {
            isCritical: true,
            alertLabel: `Hypoglycémie critique (${value} mg/dL)`,
          };
        }
        break;
    }

    return { isCritical: false };
  }

  /**
   * Ensures critical alerts are visible in offline mode
   * Returns alerts that should be cached for offline access
   */
  getCriticalAlertsForOfflineCache(alerts: SafeAlert[]): SafeAlert[] {
    return alerts.filter((a) => a.medicoLegalPriority === 'critical');
  }

  /**
   * Generates non-dismissible flag for UI
   */
  generateNonDismissibleFlag(alert: SafeAlert): {
    isDismissible: boolean;
    reason?: string;
  } {
    if (alert.medicoLegalPriority === 'critical') {
      return {
        isDismissible: false,
        reason: 'Alerte critique - doit être reconnue',
      };
    }

    return { isDismissible: true };
  }

  /**
   * Tracks alert acknowledgement for medico-legal audit
   */
  async trackAcknowledgement(
    alertId: string,
    userId: string,
    tenantId: string,
    timestamp: Date,
  ): Promise<void> {
    try {
      // Log acknowledgement to audit system
      this.logger.debug(
        `[SAFETY] Alert acknowledged: alertId=${alertId}, user=${userId}, tenant=${tenantId}`,
        { timestamp: timestamp.toISOString() },
      );

      // In production: Save to ClinicalAlertAcknowledgement table
      // For now: Just log for audit trail
    } catch (error) {
      // Fail-open: acknowledgement failures don't block
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[SAFETY] Failed to track acknowledgement: ${errorMessage}`,
        errorStack,
      );
    }
  }

  /**
   * Escalates alert through notification channels
   * Only for critical alerts
   */
  async escalateAlert(alert: SafeAlert, userId: string): Promise<void> {
    if (alert.medicoLegalPriority !== 'critical') {
      return; // Only escalate critical alerts
    }

    try {
      this.logger.warn(
        `[SAFETY] Escalating critical alert: label=${alert.label}, user=${userId}`,
      );

      // TODO: Integrate with notification service
      // - Send real-time notification (WebSocket)
      // - Send SMS for critical alerts
      // - Send email backup
      // - Alert supervisor/on-call physician if configured
    } catch (error) {
      // Fail-open
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[SAFETY] Alert escalation failed: ${errorMessage}`,
        errorStack,
      );
    }
  }

  /**
   * Validates alert state consistency
   * Used for divergence detection
   */
  async validateAlertConsistency(
    currentAlerts: SafeAlert[],
    previousAlerts: SafeAlert[],
  ): Promise<{ isConsistent: boolean; divergences: any[] }> {
    const divergences: any[] = [];

    // Check for unexpected disappearance of critical alerts
    const previousCritical = previousAlerts.filter(
      (a) => a.medicoLegalPriority === 'critical',
    );
    const currentCritical = currentAlerts.filter(
      (a) => a.medicoLegalPriority === 'critical',
    );

    for (const previous of previousCritical) {
      const stillPresent = currentCritical.some(
        (c) => c.code === previous.code,
      );
      if (!stillPresent) {
        divergences.push({
          type: 'CRITICAL_ALERT_DISAPPEARED',
          alertCode: previous.code,
          alertLabel: previous.label,
        });
      }
    }

    if (divergences.length > 0) {
      this.logger.warn(
        `[SAFETY] Alert consistency divergence detected`,
        divergences,
      );
    }

    return {
      isConsistent: divergences.length === 0,
      divergences,
    };
  }

  /**
   * UI Helper: Generates alert display configuration
   */
  getAlertDisplayConfig(alert: SafeAlert): {
    severity: 'info' | 'warning' | 'error';
    icon: string;
    isDismissible: boolean;
    requiresAction: boolean;
    backgroundColor: string;
  } {
    const baseConfig = {
      severity: 'info' as const,
      icon: '⚠️',
      isDismissible: true,
      requiresAction: false,
      backgroundColor: '#FFF3CD',
    };

    switch (alert.medicoLegalPriority) {
      case 'critical':
        return {
          ...baseConfig,
          severity: 'error' as const,
          icon: '🔴',
          isDismissible: false,
          requiresAction: true,
          backgroundColor: '#F8D7DA',
        };

      case 'high':
        return {
          ...baseConfig,
          severity: 'warning' as const,
          icon: '🟠',
          isDismissible: true,
          requiresAction: true,
          backgroundColor: '#FFF3CD',
        };

      case 'normal':
        return {
          ...baseConfig,
          severity: 'info' as const,
          icon: 'ℹ️',
          isDismissible: true,
          requiresAction: false,
          backgroundColor: '#D1ECF1',
        };

      default:
        return baseConfig;
    }
  }
}
