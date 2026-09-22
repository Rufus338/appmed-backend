import {
  Injectable,
  Logger,
  ForbiddenException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import {
  StaffMembership,
  MembershipStatus,
} from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { AuditService } from '../audit/audit.service';
import { ClientInfo } from './access-decision.service';
import { randomBytes } from 'crypto';

/**
 * Niveaux d'accès break-glass
 */
export enum BreakGlassLevel {
  EMERGENCY_READ = 'EMERGENCY_READ',         // Lecture urgente
  EMERGENCY_WRITE = 'EMERGENCY_WRITE',       // Écriture urgente
  EMERGENCY_ADMIN = 'EMERGENCY_ADMIN',       // Administration urgente
  CRITICAL_OVERRIDE = 'CRITICAL_OVERRIDE'    // Override critique (directeur uniquement)
}

/**
 * Statuts de session break-glass
 */
export enum BreakGlassStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  TERMINATED = 'TERMINATED',
  REVOKED = 'REVOKED'
}

/**
 * Données d'activation break-glass
 */
export interface BreakGlassActivationData {
  membershipId: string;
  level: BreakGlassLevel;
  justification: string;
  patientId?: string;
  resourceId?: string;
  clientInfo: ClientInfo;
  witnessId?: string; // ID témoin pour double validation
}

/**
 * Session break-glass active
 */
export interface BreakGlassSession {
  id: string;
  membershipId: string;
  level: BreakGlassLevel;
  justification: string;
  patientId?: string;
  resourceId?: string;
  activatedBy: string;
  witnessId?: string;
  startTime: Date;
  maxEndTime: Date;
  actualEndTime?: Date;
  status: BreakGlassStatus;
  actionsPerformed: string[];
  resourcesAccessed: string[];
  clientInfo: ClientInfo;
  terminationReason?: string;
}

/**
 * Résultat d'activation
 */
export interface BreakGlassActivationResult {
  session: BreakGlassSession;
  accessToken: string;
  expiresAt: Date;
  conditions: string[];
  warnings: string[];
}

/**
 * 🚨 BreakGlassService - Système d'accès d'urgence
 * 
 * OBJECTIFS:
 * - Accès d'urgence pour situations critiques
 * - Audit ultra-renforcé (temps réel)
 * - Durée limitée (30 min max)
 * - Double validation pour niveaux critiques
 * - Notification immédiate équipe sécurité
 * - Révocation immédiate possible
 * 
 * NIVEAUX D'AUTORISATION:
 * - EMERGENCY_READ: Médecins seniors + Infirmiers chefs
 * - EMERGENCY_WRITE: Médecins seniors uniquement
 * - EMERGENCY_ADMIN: Médecin directeur + Admin hôpital
 * - CRITICAL_OVERRIDE: Directeur médical uniquement
 * 
 * RÈGLES CRITIQUES:
 * - Max 3 activations par structure/24h
 * - Justification détaillée obligatoire (min 50 caractères)
 * - Notification immédiate (direction, RSSI, DPO)
 * - Audit temps réel de chaque action
 * - Auto-expiration 30 min max
 * - Révocation possible à tout moment
 */
@Injectable()
export class BreakGlassService {
  private readonly logger = new Logger(BreakGlassService.name);
  
  // Sessions actives en mémoire (en production: Redis)
  private readonly activeSessions = new Map<string, BreakGlassSession>();
  
  // Historique des activations récentes
  private readonly recentActivations = new Map<string, Date[]>();

  constructor(
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    private readonly auditService: AuditService,
  ) {
    // Auto-cleanup des sessions expirées toutes les 5 minutes
    setInterval(() => this.cleanupExpiredSessions(), 5 * 60 * 1000);
  }

  /**
   * 🚨 ACTIVATION BREAK-GLASS
   */
  async activateBreakGlass(activationData: BreakGlassActivationData): Promise<BreakGlassActivationResult> {
    const sessionId = this.generateSessionId();
    
    try {
      this.logger.warn(`Break-glass activation requested: ${sessionId}`);

      // 1. Charger et valider membership
      const membership = await this.validateMembership(activationData.membershipId);

      // 2. Vérifier autorisation pour ce niveau
      this.validateBreakGlassAuthorization(membership, activationData.level);

      // 3. Vérifier rate limiting (max 3/24h par structure)
      await this.checkBreakGlassRateLimit(membership.structureId);

      // 4. Valider justification
      this.validateJustification(activationData.justification);

      // 5. Double validation si requis
      if (this.requiresWitness(activationData.level)) {
        await this.validateWitness(activationData.witnessId, membership.structureId);
      }

      // 6. Créer session break-glass
      const session = await this.createBreakGlassSession(activationData, sessionId, membership);

      // 7. Notification immédiate équipe sécurité
      await this.notifySecurityTeamImmediate(session);

      // 8. Notification direction/DPO
      await this.notifyManagement(session);

      // 9. Générer token d'accès spécial
      const accessToken = await this.generateBreakGlassToken(session);

      // 10. Audit activation
      await this.auditBreakGlassActivation(session);

      // 11. Enregistrer dans historique
      this.recordActivation(membership.structureId);

      const result: BreakGlassActivationResult = {
        session,
        accessToken,
        expiresAt: session.maxEndTime,
        conditions: this.getBreakGlassConditions(activationData.level),
        warnings: this.getBreakGlassWarnings(activationData.level)
      };

      this.logger.warn(`Break-glass activated: ${sessionId} for ${membership.identity.fullName}`);
      return result;

    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      await this.auditBreakGlassRejected(activationData, sessionId, reason);
      this.logger.error(`Break-glass activation failed: ${sessionId} - ${reason}`);
      throw error;
    }
  }

  /**
   * 🛑 TERMINER SESSION BREAK-GLASS
   */
  async terminateBreakGlass(sessionId: string, terminatedBy: string, reason?: string): Promise<void> {
    const session = this.activeSessions.get(sessionId);
    
    if (!session) {
      throw new BadRequestException('Session break-glass non trouvée');
    }

    if (session.status !== BreakGlassStatus.ACTIVE) {
      throw new BadRequestException('Session break-glass déjà terminée');
    }

    // Terminer la session
    session.status = BreakGlassStatus.TERMINATED;
    session.actualEndTime = new Date();
    session.terminationReason = reason || 'Terminé manuellement';

    // Retirer de la liste active
    this.activeSessions.delete(sessionId);

    // Audit termination
    await this.auditBreakGlassTermination(session, terminatedBy);

    // Notification
    await this.notifyBreakGlassTermination(session);

    this.logger.warn(`Break-glass terminated: ${sessionId} by ${terminatedBy}`);
  }

  /**
   * 📝 ENREGISTRER ACTION BREAK-GLASS
   */
  async recordBreakGlassAction(sessionId: string, action: string, resourceId?: string): Promise<void> {
    const session = this.activeSessions.get(sessionId);
    
    if (!session) {
      throw new BadRequestException('Session break-glass non trouvée');
    }

    if (session.status !== BreakGlassStatus.ACTIVE) {
      throw new BadRequestException('Session break-glass inactive');
    }

    if (new Date() > session.maxEndTime) {
      // Auto-expiration
      session.status = BreakGlassStatus.EXPIRED;
      this.activeSessions.delete(sessionId);
      throw new BadRequestException('Session break-glass expirée');
    }

    // Enregistrer l'action
    session.actionsPerformed.push(`${new Date().toISOString()}: ${action}`);
    
    if (resourceId) {
      session.resourcesAccessed.push(resourceId);
    }

    // Audit temps réel
    await this.auditBreakGlassAction(session, action, resourceId);
  }

  /**
   * 📊 OBTENIR SESSIONS ACTIVES
   */
  getActiveSessions(structureId?: string): BreakGlassSession[] {
    const sessions = Array.from(this.activeSessions.values())
      .filter(s => s.status === BreakGlassStatus.ACTIVE);

    if (structureId) {
      // Filtrer par structure (nécessiterait relation membership)
      return sessions; // Simplifié
    }

    return sessions;
  }

  /**
   * 🔍 VÉRIFIER SESSION ACTIVE
   */
  isBreakGlassActive(membershipId: string): boolean {
    return Array.from(this.activeSessions.values())
      .some(s => s.membershipId === membershipId && s.status === BreakGlassStatus.ACTIVE);
  }

  /**
   * 🔒 MÉTHODES PRIVÉES DE VALIDATION
   */
  private async validateMembership(membershipId: string): Promise<StaffMembership> {
    const membership = await this.membershipRepository.findOne({
      where: { id: membershipId },
      relations: ['identity', 'roles']
    });

    if (!membership || !membership.isCurrentlyActive()) {
      throw new BadRequestException('Membership invalide ou inactif');
    }

    return membership;
  }

  private validateBreakGlassAuthorization(membership: StaffMembership, level: BreakGlassLevel): void {
    const activeRoles = membership.getActiveRoles().map(r => r.role);
    
    const authorizations = {
      [BreakGlassLevel.EMERGENCY_READ]: [
        StaffRole.MEDECIN_DIRECTEUR,
        StaffRole.MEDECIN_CHEF_SERVICE,
        StaffRole.MEDECIN_SUPERVISEUR,
        StaffRole.INFIRMIER_CHEF,
        StaffRole.ADMIN_HOPITAL
      ],
      [BreakGlassLevel.EMERGENCY_WRITE]: [
        StaffRole.MEDECIN_DIRECTEUR,
        StaffRole.MEDECIN_CHEF_SERVICE,
        StaffRole.MEDECIN_SUPERVISEUR,
        StaffRole.ADMIN_HOPITAL
      ],
      [BreakGlassLevel.EMERGENCY_ADMIN]: [
        StaffRole.MEDECIN_DIRECTEUR,
        StaffRole.ADMIN_HOPITAL
      ],
      [BreakGlassLevel.CRITICAL_OVERRIDE]: [
        StaffRole.MEDECIN_DIRECTEUR
      ]
    };

    const allowedRoles = authorizations[level];
    const hasAuthorization = activeRoles.some(role => allowedRoles.includes(role as StaffRole));

    if (!hasAuthorization) {
      throw new ForbiddenException(`Rôle insuffisant pour break-glass niveau ${level}`);
    }
  }

  private async checkBreakGlassRateLimit(structureId: string): Promise<void> {
    const recent = this.recentActivations.get(structureId) || [];
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    // Nettoyer les anciennes activations
    const recentActivations = recent.filter(date => date > oneDayAgo);
    this.recentActivations.set(structureId, recentActivations);

    if (recentActivations.length >= 3) {
      throw new HttpException(
        'Trop d\'activations break-glass (max 3/24h par structure)',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private validateJustification(justification: string): void {
    if (!justification || justification.trim().length < 50) {
      throw new BadRequestException('Justification détaillée requise (minimum 50 caractères)');
    }

    // Vérifier mots-clés d'urgence
    const emergencyKeywords = ['urgence', 'critique', 'vital', 'emergency', 'critical', 'urgent'];
    const hasEmergencyKeyword = emergencyKeywords.some(keyword => 
      justification.toLowerCase().includes(keyword)
    );

    if (!hasEmergencyKeyword) {
      throw new BadRequestException('Justification doit contenir un mot-clé d\'urgence');
    }
  }

  private requiresWitness(level: BreakGlassLevel): boolean {
    return level === BreakGlassLevel.EMERGENCY_ADMIN || 
           level === BreakGlassLevel.CRITICAL_OVERRIDE;
  }

  private async validateWitness(witnessId: string | undefined, structureId: string): Promise<void> {
    if (!witnessId) {
      throw new BadRequestException('Témoin requis pour ce niveau de break-glass');
    }

    const witness = await this.membershipRepository.findOne({
      where: { 
        id: witnessId,
        structureId,
        status: MembershipStatus.ACTIVE
      },
      relations: ['roles']
    });

    if (!witness || !witness.isCurrentlyActive()) {
      throw new BadRequestException('Témoin invalide ou inactif');
    }

    // Vérifier que le témoin a un rôle approprié
    const witnessRoles = witness.getActiveRoles().map(r => r.role);
    const validWitnessRoles = [
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_CHEF_SERVICE
    ];

    if (!witnessRoles.some(role => validWitnessRoles.includes(role as StaffRole))) {
      throw new BadRequestException('Témoin doit avoir un rôle de supervision');
    }
  }

  private async createBreakGlassSession(
    activationData: BreakGlassActivationData,
    sessionId: string,
    membership: StaffMembership
  ): Promise<BreakGlassSession> {
    const now = new Date();
    const maxDuration = this.getMaxDuration(activationData.level);
    
    const session: BreakGlassSession = {
      id: sessionId,
      membershipId: activationData.membershipId,
      level: activationData.level,
      justification: activationData.justification,
      patientId: activationData.patientId,
      resourceId: activationData.resourceId,
      activatedBy: membership.identity.id,
      witnessId: activationData.witnessId,
      startTime: now,
      maxEndTime: new Date(now.getTime() + maxDuration),
      status: BreakGlassStatus.ACTIVE,
      actionsPerformed: [],
      resourcesAccessed: [],
      clientInfo: activationData.clientInfo
    };

    // Stocker la session active
    this.activeSessions.set(sessionId, session);

    return session;
  }

  private getMaxDuration(level: BreakGlassLevel): number {
    const durations = {
      [BreakGlassLevel.EMERGENCY_READ]: 15 * 60 * 1000,    // 15 min
      [BreakGlassLevel.EMERGENCY_WRITE]: 30 * 60 * 1000,   // 30 min
      [BreakGlassLevel.EMERGENCY_ADMIN]: 20 * 60 * 1000,   // 20 min
      [BreakGlassLevel.CRITICAL_OVERRIDE]: 10 * 60 * 1000  // 10 min
    };

    return durations[level];
  }

  private getBreakGlassConditions(level: BreakGlassLevel): string[] {
    const baseConditions = [
      'Accès d\'urgence - audit renforcé',
      'Durée limitée - expiration automatique',
      'Toutes les actions sont tracées'
    ];

    const levelConditions = {
      [BreakGlassLevel.EMERGENCY_READ]: ['Lecture seule autorisée'],
      [BreakGlassLevel.EMERGENCY_WRITE]: ['Écriture limitée aux données patient'],
      [BreakGlassLevel.EMERGENCY_ADMIN]: ['Accès administratif restreint'],
      [BreakGlassLevel.CRITICAL_OVERRIDE]: ['Override critique - notification immédiate']
    };

    return [...baseConditions, ...levelConditions[level]];
  }

  private getBreakGlassWarnings(level: BreakGlassLevel): string[] {
    return [
      'Utilisation réservée aux urgences réelles',
      'Abus passible de sanctions disciplinaires',
      'Équipe sécurité notifiée en temps réel',
      'Session enregistrée et auditée'
    ];
  }

  private async generateBreakGlassToken(session: BreakGlassSession): Promise<string> {
    // En production: générer JWT spécial avec claims break-glass
    return `bg_${session.id}_${Date.now()}`;
  }

  private recordActivation(structureId: string): void {
    const recent = this.recentActivations.get(structureId) || [];
    recent.push(new Date());
    this.recentActivations.set(structureId, recent);
  }

  private cleanupExpiredSessions(): void {
    const now = new Date();
    const expiredSessions: string[] = [];

    for (const [sessionId, session] of this.activeSessions.entries()) {
      if (session.status === BreakGlassStatus.ACTIVE && now > session.maxEndTime) {
        session.status = BreakGlassStatus.EXPIRED;
        session.actualEndTime = now;
        expiredSessions.push(sessionId);
      }
    }

    // Retirer les sessions expirées
    expiredSessions.forEach(sessionId => {
      const session = this.activeSessions.get(sessionId);
      if (session) {
        this.auditBreakGlassExpiration(session);
        this.activeSessions.delete(sessionId);
      }
    });

    if (expiredSessions.length > 0) {
      this.logger.log(`Cleaned up ${expiredSessions.length} expired break-glass sessions`);
    }
  }

  private generateSessionId(): string {
    // ✅ Longueur bornée (compat colonnes varchar(36)) + aléa cryptographique.
    return `bg_${Date.now()}_${randomBytes(6).toString('hex')}`;
  }

  /**
   * 🚨 MÉTHODES D'AUDIT
   */
  private async auditBreakGlassActivation(session: BreakGlassSession): Promise<void> {
    await this.auditService.logAsync({
      identityId: session.activatedBy,
      membershipId: session.membershipId,
      action: AuditAction.BREAK_GLASS_ACTIVATED,
      resourceType: AuditResourceType.SECURITY,
      resourceId: session.id,
      success: true,
      metadata: {
        sessionId: session.id,
        level: session.level,
        justification: session.justification,
        patientId: session.patientId,
        witnessId: session.witnessId,
        maxEndTime: session.maxEndTime,
      },
      endpoint: '/security/break-glass/activate',
      httpMethod: 'POST',
      ipAddress: session.clientInfo.ipAddress,
      userAgent: session.clientInfo.userAgent,
    });
  }

  private async auditBreakGlassRejected(
    activationData: BreakGlassActivationData,
    sessionId: string,
    reason: string
  ): Promise<void> {
    await this.auditService.logAsync({
      membershipId: activationData.membershipId,
      action: AuditAction.BREAK_GLASS_REJECTED,
      resourceType: AuditResourceType.SECURITY,
      resourceId: sessionId,
      success: false,
      metadata: {
        sessionId,
        level: activationData.level,
        reason,
        justification: activationData.justification,
      },
      endpoint: '/security/break-glass/activate',
      httpMethod: 'POST',
      ipAddress: activationData.clientInfo.ipAddress,
      userAgent: activationData.clientInfo.userAgent,
    });
  }

  private async auditBreakGlassAction(session: BreakGlassSession, action: string, resourceId?: string): Promise<void> {
    await this.auditService.logAsync({
      identityId: session.activatedBy,
      membershipId: session.membershipId,
      action: AuditAction.BREAK_GLASS_ACTION,
      resourceType: AuditResourceType.SECURITY,
      resourceId: resourceId || session.id,
      success: true,
      metadata: {
        sessionId: session.id,
        breakGlassAction: action,
        level: session.level,
      },
      endpoint: '/security/break-glass/action',
      httpMethod: 'POST',
      ipAddress: session.clientInfo.ipAddress,
      userAgent: session.clientInfo.userAgent,
    });
  }

  private async auditBreakGlassTermination(session: BreakGlassSession, terminatedBy: string): Promise<void> {
    const duration = session.actualEndTime!.getTime() - session.startTime.getTime();
    
    await this.auditService.logAsync({
      identityId: session.activatedBy,
      membershipId: session.membershipId,
      action: AuditAction.BREAK_GLASS_TERMINATED,
      resourceType: AuditResourceType.SECURITY,
      resourceId: session.id,
      success: true,
      metadata: {
        sessionId: session.id,
        terminatedBy,
        reason: session.terminationReason,
        duration,
        actionsCount: session.actionsPerformed.length,
        resourcesCount: session.resourcesAccessed.length,
      },
      endpoint: '/security/break-glass/terminate',
      httpMethod: 'POST',
      ipAddress: session.clientInfo.ipAddress,
      userAgent: session.clientInfo.userAgent,
    });
  }

  private async auditBreakGlassExpiration(session: BreakGlassSession): Promise<void> {
    await this.auditService.logAsync({
      identityId: session.activatedBy,
      membershipId: session.membershipId,
      action: AuditAction.BREAK_GLASS_EXPIRED,
      resourceType: AuditResourceType.SECURITY,
      resourceId: session.id,
      success: true,
      metadata: {
        sessionId: session.id,
        actionsCount: session.actionsPerformed.length,
      },
      endpoint: '/security/break-glass/expire',
      httpMethod: 'POST',
      ipAddress: session.clientInfo.ipAddress,
      userAgent: session.clientInfo.userAgent,
    });
  }

  /**
   * 📧 MÉTHODES DE NOTIFICATION
   */
  private async notifySecurityTeamImmediate(session: BreakGlassSession): Promise<void> {
    // En production: notification Slack/Teams/Email immédiate
    this.logger.warn(`🚨 BREAK-GLASS ACTIVATED - Session: ${session.id}`, {
      level: session.level,
      activatedBy: session.activatedBy,
      justification: session.justification,
      patientId: session.patientId
    });
  }

  private async notifyManagement(session: BreakGlassSession): Promise<void> {
    // En production: notification direction médicale + DPO
    this.logger.warn(`🚨 BREAK-GLASS MANAGEMENT ALERT - Session: ${session.id}`);
  }

  private async notifyBreakGlassTermination(session: BreakGlassSession): Promise<void> {
    const duration = session.actualEndTime!.getTime() - session.startTime.getTime();
    this.logger.log(`Break-glass session terminated: ${session.id} (duration: ${duration}ms)`);
  }
}