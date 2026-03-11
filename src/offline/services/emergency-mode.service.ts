// 📁 src/offline/services/emergency-mode.service.ts
// Service de mode urgence médicale pour override temporaire des restrictions

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import { TrustLevel, TrustLevelPermissions } from '../enums/trust-level.enum';
import { MedicalAuditService } from './medical-audit.service';
import { MedicalAuditAction } from '../entities/medical-audit-log.entity';

/**
 * Types d'urgence médicale
 */
export enum EmergencyType {
  /** Urgence vitale (arrêt cardiaque, hémorragie, etc.) */
  VITAL = 'vital',
  
  /** Urgence relative (fracture, douleur intense, etc.) */
  RELATIVE = 'relative',
  
  /** Urgence différée (consultation urgente mais pas immédiate) */
  DEFERRED = 'deferred',
}

/**
 * Contexte d'urgence médicale
 */
export interface EmergencyContext {
  /** ID unique de l'urgence */
  id: string;
  
  /** Type d'urgence */
  type: EmergencyType;
  
  /** ID du staff qui a déclenché l'urgence */
  staffId: number;
  
  /** Email du staff */
  staffEmail: string;
  
  /** Rôle du staff */
  staffRole: string;
  
  /** ID du patient concerné (optionnel) */
  patientId?: number;
  
  /** Raison de l'urgence */
  reason: string;
  
  /** Timestamp de déclenchement */
  activatedAt: number;
  
  /** Durée maximale (en ms) */
  maxDuration: number;
  
  /** Timestamp d'expiration */
  expiresAt: number;
  
  /** Permissions accordées */
  grantedPermissions: Partial<TrustLevelPermissions>;
  
  /** Trust level original */
  originalTrustLevel: TrustLevel;
  
  /** Est-ce que l'urgence est encore active ? */
  isActive: boolean;
  
  /** Actions effectuées pendant l'urgence */
  actionsPerformed: EmergencyAction[];
  
  /** Signature HMAC pour intégrité */
  signature: string;
}

/**
 * Action effectuée pendant le mode urgence
 */
export interface EmergencyAction {
  timestamp: number;
  actionType: string;
  entityType: string;
  entityId?: string | number;
  description: string;
}

// Stockage des urgences actives (en mémoire)
const activeEmergencies = new Map<string, EmergencyContext>();

// Historique des urgences (pour audit)
const emergencyHistory: EmergencyContext[] = [];

@Injectable()
export class EmergencyModeService {
  private readonly logger = new Logger(EmergencyModeService.name);
  private readonly secret: string;

  // Durées par type d'urgence (en ms)
  private readonly EMERGENCY_DURATIONS: Record<EmergencyType, number> = {
    [EmergencyType.VITAL]: 2 * 60 * 60 * 1000, // 2 heures
    [EmergencyType.RELATIVE]: 1 * 60 * 60 * 1000, // 1 heure
    [EmergencyType.DEFERRED]: 30 * 60 * 1000, // 30 minutes
  };

  // Permissions accordées par type d'urgence
  private readonly EMERGENCY_PERMISSIONS: Record<EmergencyType, Partial<TrustLevelPermissions>> = {
    [EmergencyType.VITAL]: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canValidate: true,
      canPrescribe: true,
      canAccessSensitiveData: true,
    },
    [EmergencyType.RELATIVE]: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canPrescribe: true,
    },
    [EmergencyType.DEFERRED]: {
      canRead: true,
      canCreate: true,
    },
  };

  constructor(
    private configService: ConfigService,
    private auditService: MedicalAuditService,
  ) {
    this.secret = this.configService.get<string>('JWT_SECRET') || 'default-secret';
  }

  /**
   * Active le mode urgence pour un staff
   */
  async activateEmergency(
    staffId: number,
    staffEmail: string,
    staffRole: string,
    type: EmergencyType,
    reason: string,
    originalTrustLevel: TrustLevel,
    patientId?: number,
  ): Promise<EmergencyContext> {
    const now = Date.now();
    const maxDuration = this.EMERGENCY_DURATIONS[type];
    const expiresAt = now + maxDuration;

    const emergency: EmergencyContext = {
      id: crypto.randomUUID(),
      type,
      staffId,
      staffEmail,
      staffRole,
      patientId,
      reason,
      activatedAt: now,
      maxDuration,
      expiresAt,
      grantedPermissions: this.EMERGENCY_PERMISSIONS[type],
      originalTrustLevel,
      isActive: true,
      actionsPerformed: [],
      signature: '', // Calculé ci-dessous
    };

    // Calculer la signature
    emergency.signature = this.calculateSignature(emergency);

    // Stocker l'urgence
    activeEmergencies.set(emergency.id, emergency);

    // Audit log
    await this.auditService.log({
      actorId: staffId,
      actorEmail: staffEmail,
      actorRole: staffRole,
      action: MedicalAuditAction.EMERGENCY_OVERRIDE,
      entityType: 'Emergency',
      entityId: emergency.id,
      tenantId: 0, // TODO: Récupérer le tenant
      trustLevel: originalTrustLevel,
      isOnline: false,
      isEmergency: true,
      description: `Mode urgence activé: ${type} - ${reason}`,
      newData: {
        emergencyType: type,
        reason,
        patientId,
        expiresAt: new Date(expiresAt).toISOString(),
      },
    });

    this.logger.warn(
      `🚨 EMERGENCY MODE ACTIVATED: ${type} by ${staffEmail} - ${reason}`
    );

    return emergency;
  }

  /**
   * Désactive le mode urgence
   */
  async deactivateEmergency(
    emergencyId: string,
    staffId: number,
    staffEmail: string,
    staffRole: string,
  ): Promise<void> {
    const emergency = activeEmergencies.get(emergencyId);
    if (!emergency) {
      throw new Error('Emergency not found');
    }

    emergency.isActive = false;
    activeEmergencies.delete(emergencyId);

    // Ajouter à l'historique
    emergencyHistory.push(emergency);
    if (emergencyHistory.length > 1000) {
      emergencyHistory.shift();
    }

    // Audit log
    await this.auditService.log({
      actorId: staffId,
      actorEmail: staffEmail,
      actorRole: staffRole,
      action: MedicalAuditAction.EMERGENCY_ACCESS,
      entityType: 'Emergency',
      entityId: emergencyId,
      tenantId: 0,
      trustLevel: TrustLevel.FULL,
      isOnline: true,
      isEmergency: false,
      description: `Mode urgence désactivé après ${emergency.actionsPerformed.length} actions`,
      metadata: {
        duration: Date.now() - emergency.activatedAt,
        actionsCount: emergency.actionsPerformed.length,
        actions: emergency.actionsPerformed,
      },
    });

    this.logger.log(
      `✅ Emergency ${emergencyId} deactivated: ${emergency.actionsPerformed.length} actions performed`
    );
  }

  /**
   * Vérifie si un staff a un mode urgence actif
   */
  getActiveEmergency(staffId: number): EmergencyContext | null {
    for (const emergency of activeEmergencies.values()) {
      if (emergency.staffId === staffId && emergency.isActive) {
        // Vérifier l'expiration
        if (Date.now() > emergency.expiresAt) {
          this.expireEmergency(emergency.id);
          continue;
        }

        // Vérifier la signature
        if (!this.verifySignature(emergency)) {
          this.logger.error(
            `⚠️ Emergency ${emergency.id} has invalid signature - possible tampering`
          );
          activeEmergencies.delete(emergency.id);
          continue;
        }

        return emergency;
      }
    }
    return null;
  }

  /**
   * Vérifie si une permission est accordée en mode urgence
   */
  isPermissionGranted(
    emergencyId: string,
    permission: keyof TrustLevelPermissions,
  ): boolean {
    const emergency = activeEmergencies.get(emergencyId);
    if (!emergency || !emergency.isActive) {
      return false;
    }

    // Vérifier l'expiration
    if (Date.now() > emergency.expiresAt) {
      this.expireEmergency(emergencyId);
      return false;
    }

    const granted = emergency.grantedPermissions[permission];
    return typeof granted === 'boolean' ? granted : (granted || 0) > 0;
  }

  /**
   * Enregistre une action effectuée pendant le mode urgence
   */
  async recordEmergencyAction(
    emergencyId: string,
    actionType: string,
    entityType: string,
    entityId?: string | number,
    description?: string,
  ): Promise<void> {
    const emergency = activeEmergencies.get(emergencyId);
    if (!emergency) {
      throw new Error('Emergency not found');
    }

    const action: EmergencyAction = {
      timestamp: Date.now(),
      actionType,
      entityType,
      entityId,
      description: description || `${actionType} on ${entityType}`,
    };

    emergency.actionsPerformed.push(action);

    // Limite de sécurité: pas plus de 100 actions par urgence
    if (emergency.actionsPerformed.length > 100) {
      this.logger.warn(
        `Emergency ${emergencyId} has reached 100 actions limit`
      );
    }
  }

  /**
   * Expire une urgence (appelé automatiquement ou manuellement)
   */
  private async expireEmergency(emergencyId: string): Promise<void> {
    const emergency = activeEmergencies.get(emergencyId);
    if (!emergency) {
      return;
    }

    emergency.isActive = false;
    activeEmergencies.delete(emergencyId);
    emergencyHistory.push(emergency);

    this.logger.log(`Emergency ${emergencyId} expired automatically`);
  }

  /**
   * Récupère l'historique des urgences
   */
  getEmergencyHistory(staffId?: number): EmergencyContext[] {
    if (staffId) {
      return emergencyHistory.filter((e) => e.staffId === staffId);
    }
    return [...emergencyHistory];
  }

  /**
   * Récupère les urgences actives
   */
  getActiveEmergencies(): EmergencyContext[] {
    return Array.from(activeEmergencies.values()).filter((e) => {
      if (Date.now() > e.expiresAt) {
        this.expireEmergency(e.id);
        return false;
      }
      return e.isActive;
    });
  }

  /**
   * Génère un rapport d'urgence
   */
  generateEmergencyReport(emergencyId: string): string {
    const emergency = 
      activeEmergencies.get(emergencyId) ||
      emergencyHistory.find((e) => e.id === emergencyId);

    if (!emergency) {
      return 'Emergency not found';
    }

    const lines = [
      '=== EMERGENCY MODE REPORT ===',
      '',
      `ID: ${emergency.id}`,
      `Type: ${emergency.type}`,
      `Status: ${emergency.isActive ? 'ACTIVE' : 'ENDED'}`,
      '',
      '👤 STAFF',
      `  ID: ${emergency.staffId}`,
      `  Email: ${emergency.staffEmail}`,
      `  Role: ${emergency.staffRole}`,
      '',
      '⏰ TIMING',
      `  Activated: ${new Date(emergency.activatedAt).toISOString()}`,
      `  Expires: ${new Date(emergency.expiresAt).toISOString()}`,
      `  Duration: ${Math.round((Date.now() - emergency.activatedAt) / 60000)} minutes`,
      '',
      '📋 REASON',
      `  ${emergency.reason}`,
      '',
      `👨‍⚕️ PATIENT: ${emergency.patientId || 'Not specified'}`,
      '',
      `🔐 ORIGINAL TRUST LEVEL: ${emergency.originalTrustLevel}`,
      '',
      '📝 ACTIONS PERFORMED',
      ...emergency.actionsPerformed.map(
        (a, i) => `  ${i + 1}. ${new Date(a.timestamp).toISOString()} - ${a.description}`
      ),
      '',
      '================================',
    ];

    return lines.join('\n');
  }

  /**
   * Calcule la signature HMAC d'une urgence
   */
  private calculateSignature(emergency: Omit<EmergencyContext, 'signature'>): string {
    const data = JSON.stringify({
      id: emergency.id,
      type: emergency.type,
      staffId: emergency.staffId,
      patientId: emergency.patientId,
      activatedAt: emergency.activatedAt,
      expiresAt: emergency.expiresAt,
      reason: emergency.reason,
    });

    return crypto
      .createHmac('sha256', this.secret)
      .update(data)
      .digest('hex');
  }

  /**
   * Vérifie la signature d'une urgence
   */
  private verifySignature(emergency: EmergencyContext): boolean {
    const { signature, ...rest } = emergency;
    const expectedSignature = this.calculateSignature(rest);

    try {
      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      );
    } catch {
      return false;
    }
  }
}

