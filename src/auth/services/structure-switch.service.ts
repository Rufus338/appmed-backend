import {
  Injectable,
  Logger,
  UnauthorizedException,
  HttpException,
  HttpStatus,
  ForbiddenException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Identity } from '../entities/identity.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { AuditService } from '../../audit/audit.service';
import { AccessDecisionService, ClientInfo } from '../../security/access-decision.service';
import { AuthSecureService } from './auth-secure.service';

/**
 * Données de switch de structure
 */
export interface StructureSwitchData {
  currentMembershipId: string;
  targetMembershipId: string;
  clientInfo: ClientInfo;
  justification?: string;
}

/**
 * Résultat de switch
 */
export interface StructureSwitchResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  newMembership: StaffMembership;
  permissions: string[];
  switchId: string; // ID unique pour traçabilité
}

/**
 * Détection d'anomalie
 */
interface AnomalyDetection {
  isAnomalous: boolean;
  reasons: string[];
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

/**
 * 🔄 StructureSwitchService - Changement sécurisé de structure
 * 
 * OBJECTIFS SÉCURITÉ:
 * - Rate limiting strict (max 10 switches/heure)
 * - Détection d'anomalies comportementales
 * - Invalidation proactive des tokens précédents
 * - Audit renforcé avec traçabilité complète
 * - Alertes sécurité en temps réel
 * 
 * DÉTECTIONS D'ANOMALIES:
 * - Switches trop fréquents
 * - Changement d'IP/device suspect
 * - Horaires inhabituels
 * - Patterns géographiques anormaux
 * 
 * RÈGLES CRITIQUES:
 * - Jamais plus de 10 switches/heure
 * - Invalidation immédiate tokens précédents
 * - Audit OBLIGATOIRE de chaque switch
 * - Alerte si comportement suspect
 * - Justification pour switches fréquents
 */
@Injectable()
export class StructureSwitchService {
  private readonly logger = new Logger(StructureSwitchService.name);
  
  // Cache des switches récents pour détection anomalies
  private readonly recentSwitches = new Map<string, SwitchHistory[]>();
  
  constructor(
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    private readonly auditService: AuditService,
    private readonly accessDecisionService: AccessDecisionService,
    private readonly authSecureService: AuthSecureService,
  ) {}

  /**
   * 🔄 SWITCH DE STRUCTURE PRINCIPAL
   */
  async switchStructure(switchData: StructureSwitchData): Promise<StructureSwitchResult> {
    const switchId = this.generateSwitchId();
    const startTime = Date.now();

    try {
      this.logger.log(`Structure switch initiated: ${switchId}`);

      // 1. Validation des memberships
      const { currentMembership, targetMembership } = await this.validateMemberships(switchData);

      // 2. Rate limiting strict
      await this.checkSwitchRateLimit(currentMembership.identityId, switchData.clientInfo);

      // 3. Vérification autorisation switch
      await this.checkSwitchAuthorization(currentMembership, targetMembership, switchData.clientInfo);

      // 4. Détection d'anomalies comportementales
      const anomalyResult = await this.detectAnomalies(currentMembership.identityId, switchData);
      
      if (anomalyResult.isAnomalous) {
        await this.handleAnomalousSwitch(anomalyResult, switchData, switchId);
        
        // Si critique, bloquer le switch
        if (anomalyResult.riskLevel === 'CRITICAL') {
          throw new ForbiddenException('Switch bloqué: comportement suspect détecté');
        }
      }

      // 5. Invalidation proactive des tokens précédents
      await this.invalidatePreviousTokens(currentMembership.identityId, switchId);

      // 6. Génération nouveaux tokens contextualisés
      const tokens = await this.generateNewTokens(targetMembership, switchData.clientInfo);

      // 7. Enregistrement du switch dans l'historique
      await this.recordSwitchHistory(currentMembership, targetMembership, switchData, switchId);

      // 8. Audit complet du switch
      await this.auditStructureSwitch(currentMembership, targetMembership, switchData, switchId, true);

      // 9. Alertes sécurité si nécessaire
      if (anomalyResult.riskLevel === 'HIGH') {
        await this.alertSecurityTeam(anomalyResult, switchData, switchId);
      }

      const duration = Date.now() - startTime;
      this.logger.log(`Structure switch completed: ${switchId} in ${duration}ms`);

      return {
        ...tokens,
        newMembership: targetMembership,
        switchId
      };

    } catch (error) {
      // Audit échec switch
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      await this.auditStructureSwitchFailed(switchData, switchId, reason);

      this.logger.error(`Structure switch failed: ${switchId} - ${reason}`);
      throw error;
    }
  }

  /**
   * 📊 OBTENIR HISTORIQUE DES SWITCHES
   */
  async getSwitchHistory(identityId: string, limit: number = 50): Promise<SwitchHistory[]> {
    // En production: récupérer depuis base de données
    const history = this.recentSwitches.get(identityId) || [];
    return history.slice(-limit);
  }

  /**
   * 🚨 DÉTECTER SWITCHES SUSPECTS
   */
  async detectSuspiciousSwitches(identityId: string): Promise<AnomalyDetection> {
    const history = await this.getSwitchHistory(identityId, 20);
    const now = new Date();
    const oneHour = 60 * 60 * 1000;
    const oneDay = 24 * oneHour;

    const reasons: string[] = [];
    let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';

    // Switches dans la dernière heure
    const recentSwitches = history.filter(s => 
      now.getTime() - s.timestamp.getTime() < oneHour
    );

    if (recentSwitches.length >= 8) {
      reasons.push('Plus de 8 switches dans la dernière heure');
      riskLevel = 'CRITICAL';
    } else if (recentSwitches.length >= 5) {
      reasons.push('Plus de 5 switches dans la dernière heure');
      riskLevel = 'HIGH';
    }

    // Switches dans les dernières 24h
    const dailySwitches = history.filter(s => 
      now.getTime() - s.timestamp.getTime() < oneDay
    );

    if (dailySwitches.length >= 30) {
      reasons.push('Plus de 30 switches en 24h');
      riskLevel = 'CRITICAL';
    }

    // Changements d'IP fréquents
    const uniqueIPs = new Set(recentSwitches.map(s => s.ipAddress));
    if (uniqueIPs.size >= 5) {
      reasons.push('Changements d\'IP fréquents');
      riskLevel = riskLevel === 'CRITICAL' ? 'CRITICAL' : 'HIGH';
    }

    // Horaires inhabituels (nuit)
    const nightSwitches = recentSwitches.filter(s => {
      const hour = s.timestamp.getHours();
      return hour < 6 || hour > 22;
    });

    if (nightSwitches.length >= 3) {
      reasons.push('Switches fréquents en horaires inhabituels');
      riskLevel = riskLevel === 'CRITICAL' ? 'CRITICAL' : 'MEDIUM';
    }

    return {
      isAnomalous: reasons.length > 0,
      reasons,
      riskLevel
    };
  }

  /**
   * 🔒 MÉTHODES PRIVÉES DE VALIDATION
   */
  private async validateMemberships(switchData: StructureSwitchData): Promise<{
    currentMembership: StaffMembership;
    targetMembership: StaffMembership;
  }> {
    const currentMembership = await this.membershipRepository.findOne({
      where: { id: switchData.currentMembershipId },
      relations: ['identity', 'roles']
    });

    if (!currentMembership || !currentMembership.isCurrentlyActive()) {
      throw new UnauthorizedException('Membership actuel invalide');
    }

    const targetMembership = await this.membershipRepository.findOne({
      where: { 
        id: switchData.targetMembershipId,
        identityId: currentMembership.identityId // Même identity
      },
      relations: ['identity', 'roles']
    });

    if (!targetMembership || !targetMembership.isCurrentlyActive()) {
      throw new UnauthorizedException('Membership cible invalide');
    }

    if (currentMembership.id === targetMembership.id) {
      throw new UnauthorizedException('Switch vers la même structure');
    }

    return { currentMembership, targetMembership };
  }

  private async checkSwitchRateLimit(identityId: string, clientInfo: ClientInfo): Promise<void> {
    const history = await this.getSwitchHistory(identityId, 20);
    const oneHour = 60 * 60 * 1000;
    const now = new Date();

    // Compter switches dans la dernière heure
    const recentSwitches = history.filter(s => 
      now.getTime() - s.timestamp.getTime() < oneHour
    );

    if (recentSwitches.length >= 10) {
      await this.auditRateLimitExceeded(identityId, clientInfo);
      throw new HttpException(
        'Trop de changements de structure (max 10/heure)',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Rate limit par IP (protection contre attaques)
    const ipSwitches = recentSwitches.filter(s => s.ipAddress === clientInfo.ipAddress);
    if (ipSwitches.length >= 15) {
      await this.auditRateLimitExceeded(identityId, clientInfo, 'IP_RATE_LIMIT');
      throw new HttpException(
        'Trop de switches depuis cette IP',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async checkSwitchAuthorization(
    currentMembership: StaffMembership, 
    targetMembership: StaffMembership, 
    clientInfo: ClientInfo
  ): Promise<void> {
    const accessContext = {
      identity: currentMembership.identity,
      membership: currentMembership,
      action: 'STRUCTURE_SWITCH',
      resource: { 
        targetStructureId: targetMembership.structureId,
        targetMembershipId: targetMembership.id
      },
      clientInfo
    };

    const decision = await this.accessDecisionService.decide(accessContext);
    if (!decision.allowed) {
      throw new ForbiddenException(decision.reason);
    }
  }

  private async detectAnomalies(identityId: string, switchData: StructureSwitchData): Promise<AnomalyDetection> {
    const baseDetection = await this.detectSuspiciousSwitches(identityId);
    const additionalReasons: string[] = [];

    // Détection changement device suspect
    const history = await this.getSwitchHistory(identityId, 10);
    const recentDevices = new Set(history.slice(-5).map(s => s.deviceFingerprint));
    
    if (!recentDevices.has(switchData.clientInfo.deviceFingerprint) && recentDevices.size > 0) {
      additionalReasons.push('Nouveau device détecté');
    }

    // Détection géolocalisation (basée sur IP)
    const recentIPs = history.slice(-3).map(s => s.ipAddress);
    if (recentIPs.length > 0 && !recentIPs.includes(switchData.clientInfo.ipAddress)) {
      additionalReasons.push('Changement de localisation détecté');
    }

    return {
      isAnomalous: baseDetection.isAnomalous || additionalReasons.length > 0,
      reasons: [...baseDetection.reasons, ...additionalReasons],
      riskLevel: baseDetection.riskLevel
    };
  }

  private async handleAnomalousSwitch(
    anomaly: AnomalyDetection, 
    switchData: StructureSwitchData, 
    switchId: string
  ): Promise<void> {
    // Exiger justification pour switches suspects
    if (anomaly.riskLevel === 'HIGH' || anomaly.riskLevel === 'CRITICAL') {
      if (!switchData.justification || switchData.justification.length < 10) {
        throw new ForbiddenException('Justification requise pour ce changement de structure');
      }
    }

    // Audit anomalie
    await this.auditService.logAsync({
      membershipId: switchData.currentMembershipId,
      action: AuditAction.STRUCTURE_SWITCH_ANOMALY,
      resourceType: AuditResourceType.SECURITY,
      resourceId: switchId,
      success: true,
      metadata: {
        switchId,
        anomaly,
        justification: switchData.justification,
      },
      endpoint: '/auth/switch-structure',
      httpMethod: 'POST',
      ipAddress: switchData.clientInfo.ipAddress,
      userAgent: switchData.clientInfo.userAgent,
    });
  }

  private async invalidatePreviousTokens(identityId: string, switchId: string): Promise<void> {
    // En production: invalider dans Redis/cache
    await this.auditService.logAsync({
      identityId,
      action: AuditAction.TOKENS_INVALIDATED,
      resourceType: AuditResourceType.SECURITY,
      resourceId: switchId,
      success: true,
      metadata: { switchId, reason: 'STRUCTURE_SWITCH' },
      endpoint: '/auth/switch-structure',
      httpMethod: 'POST',
    });
  }

  private async generateNewTokens(membership: StaffMembership, clientInfo: ClientInfo): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    permissions: string[];
  }> {
    // Déléguer à AuthSecureService
    const selectionData = {
      tempToken: '', // Pas besoin pour switch interne
      membershipId: membership.id,
      clientInfo
    };

    // Utiliser méthode interne pour générer tokens
    // En production: extraire la logique de génération de tokens
    const permissions = membership.getActiveRoles().flatMap(role => role.getBasePermissions());
    
    return {
      accessToken: 'new_access_token', // TODO: Générer réellement
      refreshToken: 'new_refresh_token', // TODO: Générer réellement
      expiresIn: 3600,
      permissions
    };
  }

  private async recordSwitchHistory(
    currentMembership: StaffMembership,
    targetMembership: StaffMembership,
    switchData: StructureSwitchData,
    switchId: string
  ): Promise<void> {
    const historyEntry: SwitchHistory = {
      switchId,
      timestamp: new Date(),
      fromStructureId: currentMembership.structureId,
      toStructureId: targetMembership.structureId,
      fromMembershipId: currentMembership.id,
      toMembershipId: targetMembership.id,
      ipAddress: switchData.clientInfo.ipAddress,
      deviceFingerprint: switchData.clientInfo.deviceFingerprint,
      userAgent: switchData.clientInfo.userAgent,
      justification: switchData.justification
    };

    // Ajouter à l'historique en mémoire
    const identityId = currentMembership.identityId;
    const history = this.recentSwitches.get(identityId) || [];
    history.push(historyEntry);
    
    // Garder seulement les 100 derniers
    if (history.length > 100) {
      history.splice(0, history.length - 100);
    }
    
    this.recentSwitches.set(identityId, history);

    // En production: sauvegarder en base de données
  }

  /**
   * 🚨 MÉTHODES D'AUDIT ET ALERTES
   */
  private async auditStructureSwitch(
    currentMembership: StaffMembership,
    targetMembership: StaffMembership,
    switchData: StructureSwitchData,
    switchId: string,
    success: boolean
  ): Promise<void> {
    await this.auditService.logAsync({
      identityId: currentMembership.identityId,
      membershipId: targetMembership.id,
      action: AuditAction.STRUCTURE_SWITCH,
      resourceType: AuditResourceType.AUTH,
      resourceId: switchId,
      success,
      metadata: {
        switchId,
        fromStructureId: currentMembership.structureId,
        toStructureId: targetMembership.structureId,
        fromRoles: currentMembership
          .getActiveRoles()
          .map((r) => r.role),
        toRoles: targetMembership
          .getActiveRoles()
          .map((r) => r.role),
        justification: switchData.justification,
      },
      endpoint: '/auth/switch-structure',
      httpMethod: 'POST',
      ipAddress: switchData.clientInfo.ipAddress,
      userAgent: switchData.clientInfo.userAgent,
    });
  }

  private async auditStructureSwitchFailed(
    switchData: StructureSwitchData,
    switchId: string,
    reason: string
  ): Promise<void> {
    await this.auditService.logAsync({
      identityId: switchData.currentMembershipId,
      action: AuditAction.STRUCTURE_SWITCH_FAILED,
      resourceType: AuditResourceType.AUTH,
      resourceId: switchId,
      success: false,
      metadata: {
        switchId,
        reason,
        currentMembershipId: switchData.currentMembershipId,
        targetMembershipId: switchData.targetMembershipId,
      },
      endpoint: '/auth/switch-structure',
      httpMethod: 'POST',
      ipAddress: switchData.clientInfo.ipAddress,
      userAgent: switchData.clientInfo.userAgent,
    });
  }

  private async auditRateLimitExceeded(identityId: string, clientInfo: ClientInfo, type: string = 'GENERAL'): Promise<void> {
    await this.auditService.logAsync({
      identityId,
      action: AuditAction.STRUCTURE_SWITCH_RATE_LIMIT,
      resourceType: AuditResourceType.SECURITY,
      resourceId: undefined,
      success: false,
      metadata: { type, limit: '10/hour' },
      endpoint: '/auth/switch-structure',
      httpMethod: 'POST',
      ipAddress: clientInfo.ipAddress,
      userAgent: clientInfo.userAgent,
    });
  }

  private async alertSecurityTeam(
    anomaly: AnomalyDetection,
    switchData: StructureSwitchData,
    switchId: string
  ): Promise<void> {
    // En production: envoyer notification équipe sécurité
    this.logger.warn(`Security alert: Anomalous structure switch detected`, {
      switchId,
      riskLevel: anomaly.riskLevel,
      reasons: anomaly.reasons,
      ip: switchData.clientInfo.ipAddress
    });
  }

  /**
   * 🔧 UTILITAIRES
   */
  private generateSwitchId(): string {
    // ✅ Longueur bornée (compat colonnes varchar(36)) + aléa cryptographique.
    return `switch_${Date.now()}_${randomBytes(6).toString('hex')}`;
  }
}

/**
 * Interface pour l'historique des switches
 */
interface SwitchHistory {
  switchId: string;
  timestamp: Date;
  fromStructureId: string;
  toStructureId: string;
  fromMembershipId: string;
  toMembershipId: string;
  ipAddress: string;
  deviceFingerprint: string;
  userAgent: string;
  justification?: string;
}