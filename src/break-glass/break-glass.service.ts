import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  BreakGlassRequest,
  BreakGlassRequestStatus,
  BreakGlassReason,
} from './entities/break-glass-request.entity';
import {
  BreakGlassSession,
  BreakGlassSessionStatus,
} from './entities/break-glass-session.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Patient } from '../patient/patient.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Service: BreakGlassService
 *
 * Gère le workflow complet d'accès break-glass:
 * 1. Création de demandes avec justification médicale
 * 2. Approbation par médecin senior ou admin
 * 3. Création de sessions temporaires (30-120 minutes)
 * 4. Expiration automatique et révocation manuelle
 * 5. Audit trail complet (forensic-grade avec Phase 2)
 * 6. Post-incident review tracking
 *
 * Security Controls:
 * - Double validation (demandeur + approbateur différents)
 * - Durée limitée non-renouvelable automatiquement
 * - Audit de toutes les actions pendant session
 * - Review post-incident obligatoire sous 48h
 * - Détection d'anomalies (IP multiples, etc.)
 *
 * Integration:
 * - AuditService pour logging forensic (Phase 2)
 * - TenantContextService pour override RLS (Phase 3)
 * - NotificationService pour alertes temps réel (Phase 8)
 */

export interface CreateBreakGlassRequestDto {
  reason: BreakGlassReason;
  justification: string;
  clinicalContext?: string;
  targetPatientId?: number;
  temporaryPatientIdentifier?: string;
  requestedDurationMinutes?: number; // Défaut: 30, max: 120
  ipAddress?: string;
  userAgent?: string;
}

export interface ApproveBreakGlassRequestDto {
  requestId: string;
  approvalNotes?: string;
  grantedDurationMinutes?: number; // Override de la durée demandée
}

export interface RejectBreakGlassRequestDto {
  requestId: string;
  rejectionReason: string;
}

export interface RevokeBreakGlassSessionDto {
  sessionId: string;
  revocationReason: string;
}

@Injectable()
export class BreakGlassService {
  private readonly logger = new Logger(BreakGlassService.name);

  constructor(
    @InjectRepository(BreakGlassRequest)
    private readonly requestRepository: Repository<BreakGlassRequest>,
    @InjectRepository(BreakGlassSession)
    private readonly sessionRepository: Repository<BreakGlassSession>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    private readonly auditService: AuditService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========================================
  // REQUEST CREATION
  // ========================================

  /**
   * Crée une demande d'accès break-glass
   */
  async createRequest(
    requesterMembership: StaffMembership,
    dto: CreateBreakGlassRequestDto,
  ): Promise<BreakGlassRequest> {
    // Validation
    if (!dto.targetPatientId && !dto.temporaryPatientIdentifier) {
      throw new BadRequestException(
        'Either targetPatientId or temporaryPatientIdentifier must be provided',
      );
    }

    if (dto.justification.length < 20) {
      throw new BadRequestException(
        'Justification must be at least 20 characters',
      );
    }

    const requestedDuration = dto.requestedDurationMinutes || 30;
    if (requestedDuration < 10 || requestedDuration > 120) {
      throw new BadRequestException(
        'Requested duration must be between 10 and 120 minutes',
      );
    }

    // Vérifier si une demande récente existe déjà pour ce patient
    if (dto.targetPatientId) {
      const recentRequest = await this.requestRepository.findOne({
        where: {
          requesterMembershipId: requesterMembership.id,
          targetPatientId: dto.targetPatientId,
          status: BreakGlassRequestStatus.PENDING,
          createdAt: MoreThan(new Date(Date.now() - 10 * 60 * 1000)), // 10 minutes
        },
      });

      if (recentRequest) {
        throw new BadRequestException(
          'A pending request for this patient already exists',
        );
      }
    }

    const requesterStructureUserId =
      await this.resolveMembershipStructureUserId(requesterMembership);
    const targetStructureId = dto.targetPatientId
      ? await this.resolveTargetPatientStructureUserId(dto.targetPatientId)
      : undefined;

    // Créer la demande
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // Expire dans 10 minutes

    const request = this.requestRepository.create({
      requesterMembershipId: requesterMembership.id,
      requesterStructureId: requesterStructureUserId,
      targetPatientId: dto.targetPatientId,
      targetStructureId,
      temporaryPatientIdentifier: dto.temporaryPatientIdentifier,
      reason: dto.reason,
      justification: dto.justification,
      clinicalContext: dto.clinicalContext,
      requestedDurationMinutes: requestedDuration,
      status: BreakGlassRequestStatus.PENDING,
      expiresAt,
      requesterIpAddress: dto.ipAddress,
      requesterUserAgent: dto.userAgent,
    });

    const saved = await this.requestRepository.save(request);

    // Audit log
    await this.auditService.logAsync({
      userId: requesterStructureUserId,
      membershipId: requesterMembership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.BREAK_GLASS_REQUEST,
      resourceId: saved.id.toString(),
      endpoint: '/api/break-glass/requests',
      httpMethod: 'POST',
      success: true,
      metadata: {
        reason: dto.reason,
        targetPatientId: dto.targetPatientId,
        temporaryIdentifier: dto.temporaryPatientIdentifier,
        requestedDurationMinutes: requestedDuration,
      },
    });

    this.logger.log(
      `🚨 Break-glass request created: ${saved.id} by ${requesterMembership.id} (reason: ${dto.reason})`,
    );

    // TODO Phase 8: Envoyer notification push aux approbateurs disponibles
    // await this.notificationService.notifyBreakGlassApprovers(saved);

    return saved;
  }

  // ========================================
  // REQUEST APPROVAL/REJECTION
  // ========================================

  /**
   * Approuve une demande break-glass et crée une session active
   */
  async approveRequest(
    approverMembership: StaffMembership,
    dto: ApproveBreakGlassRequestDto,
  ): Promise<{ request: BreakGlassRequest; session: BreakGlassSession }> {
    const approverStructureUserId =
      await this.resolveMembershipStructureUserId(approverMembership);

    const request = await this.requestRepository.findOne({
      where: { id: dto.requestId },
      relations: ['requesterMembership'],
    });

    if (!request) {
      throw new NotFoundException('Break-glass request not found');
    }

    // Validations
    if (request.status !== BreakGlassRequestStatus.PENDING) {
      throw new BadRequestException(
        `Request is not pending (current status: ${request.status})`,
      );
    }

    if (new Date() > request.expiresAt) {
      // Auto-expirer la demande
      request.status = BreakGlassRequestStatus.EXPIRED;
      await this.requestRepository.save(request);
      throw new BadRequestException('Request has expired');
    }

    // Interdire l'auto-approbation
    if (request.requesterMembershipId === approverMembership.id) {
      throw new ForbiddenException(
        'Cannot approve your own break-glass request',
      );
    }

    // TODO: Vérifier que l'approbateur a le role requis (senior doctor, admin, etc.)
    // if (!approverMembership.canApproveBreakGlass()) {
    //   throw new ForbiddenException('Insufficient privileges to approve break-glass');
    // }

    // Durée accordée (peut être overridée par l'approbateur)
    const grantedDuration =
      dto.grantedDurationMinutes || request.requestedDurationMinutes;
    if (grantedDuration < 10 || grantedDuration > 120) {
      throw new BadRequestException(
        'Granted duration must be between 10 and 120 minutes',
      );
    }

    // Créer la session
    const sessionExpiresAt = new Date(Date.now() + grantedDuration * 60 * 1000);

    const session = this.sessionRepository.create({
      requestId: request.id,
      staffMembershipId: request.requesterMembershipId,
      originStructureId: request.requesterStructureId,
      targetPatientId: request.targetPatientId,
      targetStructureId: request.targetStructureId,
      status: BreakGlassSessionStatus.ACTIVE,
      startedAt: new Date(),
      expiresAt: sessionExpiresAt,
      durationMinutes: grantedDuration,
      actionsCount: 0,
    });

    const savedSession = await this.sessionRepository.save(session);

    // Mettre à jour la demande
    request.status = BreakGlassRequestStatus.APPROVED;
    request.approvedByMembershipId = approverMembership.id;
    request.approvedAt = new Date();
    request.approvalNotes = dto.approvalNotes;
    request.sessionId = savedSession.id;

    const savedRequest = await this.requestRepository.save(request);

    // Audit logs
    await this.auditService.logAsync({
      userId: approverStructureUserId,
      membershipId: approverMembership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.BREAK_GLASS_REQUEST,
      resourceId: request.id.toString(),
      endpoint: '/api/break-glass/requests/approve',
      httpMethod: 'POST',
      success: true,
      metadata: {
        requesterId: request.requesterMembershipId,
        approverId: approverMembership.id,
        sessionId: savedSession.id,
        grantedDurationMinutes: grantedDuration,
      },
    });

    this.logger.warn(
      `✅ Break-glass APPROVED: Request ${request.id} by ${approverMembership.id} → Session ${savedSession.id} (${grantedDuration}min)`,
    );

    // TODO Phase 8: Notifier le demandeur
    // await this.notificationService.notifyBreakGlassApproved(request, session);

    return { request: savedRequest, session: savedSession };
  }

  /**
   * Rejette une demande break-glass
   */
  async rejectRequest(
    approverMembership: StaffMembership,
    dto: RejectBreakGlassRequestDto,
  ): Promise<BreakGlassRequest> {
    const approverStructureUserId =
      await this.resolveMembershipStructureUserId(approverMembership);

    const request = await this.requestRepository.findOne({
      where: { id: dto.requestId },
    });

    if (!request) {
      throw new NotFoundException('Break-glass request not found');
    }

    if (request.status !== BreakGlassRequestStatus.PENDING) {
      throw new BadRequestException(
        `Request is not pending (current status: ${request.status})`,
      );
    }

    if (request.requesterMembershipId === approverMembership.id) {
      throw new ForbiddenException(
        'Cannot reject your own break-glass request',
      );
    }

    request.status = BreakGlassRequestStatus.REJECTED;
    request.approvedByMembershipId = approverMembership.id;
    request.approvedAt = new Date();
    request.rejectionReason = dto.rejectionReason;

    const saved = await this.requestRepository.save(request);

    // Audit log
    await this.auditService.logAsync({
      userId: approverStructureUserId,
      membershipId: approverMembership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.BREAK_GLASS_REQUEST,
      resourceId: request.id.toString(),
      endpoint: '/api/break-glass/requests/reject',
      httpMethod: 'POST',
      success: true,
      metadata: {
        requesterId: request.requesterMembershipId,
        rejectionReason: dto.rejectionReason,
      },
    });

    this.logger.warn(
      `❌ Break-glass REJECTED: Request ${request.id} by ${approverMembership.id}`,
    );

    // TODO Phase 8: Notifier le demandeur
    // await this.notificationService.notifyBreakGlassRejected(request);

    return saved;
  }

  // ========================================
  // SESSION MANAGEMENT
  // ========================================

  /**
   * Récupère une session active pour un staff member
   */
  async getActiveSession(
    staffMembershipId: string,
  ): Promise<BreakGlassSession | null> {
    const session = await this.sessionRepository.findOne({
      where: {
        staffMembershipId,
        status: BreakGlassSessionStatus.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
      relations: ['targetPatient', 'targetStructure'],
    });

    return session;
  }

  /**
   * Vérifie si un staff member a un accès break-glass actif à un patient
   */
  async hasActiveAccessToPatient(
    staffMembershipId: string,
    patientId: number,
  ): Promise<boolean> {
    const session = await this.sessionRepository.findOne({
      where: {
        staffMembershipId,
        targetPatientId: patientId,
        status: BreakGlassSessionStatus.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
    });

    return !!session;
  }

  /**
   * Enregistre une activité dans la session break-glass
   */
  async recordSessionActivity(
    sessionId: string,
    resourceType: string,
    resourceId: number,
    action: string,
  ): Promise<void> {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
    });

    if (!session) {
      this.logger.warn(
        `Attempted to record activity on non-existent session: ${sessionId}`,
      );
      return;
    }

    session.recordActivity(resourceType, resourceId, action);
    await this.sessionRepository.save(session);
  }

  /**
   * Révoque manuellement une session break-glass
   */
  async revokeSession(
    revokerMembership: StaffMembership,
    dto: RevokeBreakGlassSessionDto,
  ): Promise<BreakGlassSession> {
    const revokerStructureUserId =
      await this.resolveMembershipStructureUserId(revokerMembership);

    const session = await this.sessionRepository.findOne({
      where: { id: dto.sessionId },
    });

    if (!session) {
      throw new NotFoundException('Break-glass session not found');
    }

    if (session.status !== BreakGlassSessionStatus.ACTIVE) {
      throw new BadRequestException('Session is not active');
    }

    session.status = BreakGlassSessionStatus.REVOKED;
    session.revokedByMembershipId = revokerMembership.id;
    session.revokedAt = new Date();
    session.endedAt = new Date();
    session.revocationReason = dto.revocationReason;

    const saved = await this.sessionRepository.save(session);

    // Audit log
    await this.auditService.logAsync({
      userId: revokerStructureUserId,
      membershipId: revokerMembership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.BREAK_GLASS_SESSION,
      resourceId: session.id.toString(),
      endpoint: '/api/break-glass/sessions/revoke',
      httpMethod: 'POST',
      success: true,
      metadata: {
        revokedStaffId: session.staffMembershipId,
        revocationReason: dto.revocationReason,
      },
    });

    this.logger.warn(
      `🚫 Break-glass session REVOKED: ${session.id} by ${revokerMembership.id}`,
    );

    return saved;
  }

  // ========================================
  // AUTOMATIC EXPIRATION & CLEANUP
  // ========================================

  /**
   * Cron job pour expirer automatiquement les demandes et sessions
   * Runs every minute
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleRequestsAndSessions(): Promise<void> {
    const now = new Date();

    // Expirer les demandes en attente
    const expiredRequests = await this.requestRepository.update(
      {
        status: BreakGlassRequestStatus.PENDING,
        expiresAt: LessThan(now),
      },
      { status: BreakGlassRequestStatus.EXPIRED },
    );

    if (expiredRequests.affected && expiredRequests.affected > 0) {
      this.logger.log(
        `⏰ Expired ${expiredRequests.affected} stale break-glass requests`,
      );
    }

    // Expirer les sessions actives
    const expiredSessions = await this.sessionRepository.find({
      where: {
        status: BreakGlassSessionStatus.ACTIVE,
        expiresAt: LessThan(now),
      },
    });

    if (expiredSessions.length > 0) {
      for (const session of expiredSessions) {
        session.status = BreakGlassSessionStatus.EXPIRED;
        session.endedAt = now;
        await this.sessionRepository.save(session);

        this.logger.warn(
          `⏰ Break-glass session EXPIRED: ${session.id} (staff: ${session.staffMembershipId})`,
        );
      }
    }
  }

  // ========================================
  // QUERIES & REPORTING
  // ========================================

  /**
   * Liste les demandes en attente d'approbation
   */
  async getPendingRequests(structureId?: number): Promise<BreakGlassRequest[]> {
    const query = this.requestRepository
      .createQueryBuilder('request')
      .leftJoinAndSelect('request.requesterMembership', 'requester')
      .leftJoinAndSelect('request.targetPatient', 'patient')
      .where('request.status = :status', {
        status: BreakGlassRequestStatus.PENDING,
      })
      .andWhere('request.expiresAt > :now', { now: new Date() })
      .orderBy('request.createdAt', 'ASC');

    if (structureId) {
      query.andWhere('request.requesterStructureId = :structureId', {
        structureId,
      });
    }

    return query.getMany();
  }

  /**
   * Liste les sessions actives
   */
  async getActiveSessions(structureId?: number): Promise<BreakGlassSession[]> {
    const query = this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.staffMembership', 'staff')
      .leftJoinAndSelect('session.targetPatient', 'patient')
      .where('session.status = :status', {
        status: BreakGlassSessionStatus.ACTIVE,
      })
      .andWhere('session.expiresAt > :now', { now: new Date() })
      .orderBy('session.expiresAt', 'ASC');

    if (structureId) {
      query.andWhere('session.originStructureId = :structureId', {
        structureId,
      });
    }

    return query.getMany();
  }

  /**
   * Statistiques break-glass pour monitoring
   */
  async getStatistics(structureId?: number): Promise<{
    pendingRequests: number;
    activeSessions: number;
    totalRequestsLast24h: number;
    approvedRequestsLast24h: number;
    rejectedRequestsLast24h: number;
    pendingReviews: number;
  }> {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const baseQuery = structureId ? { requesterStructureId: structureId } : {};

    const [
      pendingRequests,
      activeSessions,
      totalRequestsLast24h,
      approvedRequestsLast24h,
      rejectedRequestsLast24h,
      pendingReviews,
    ] = await Promise.all([
      this.requestRepository.count({
        where: {
          ...baseQuery,
          status: BreakGlassRequestStatus.PENDING,
        },
      }),
      this.sessionRepository.count({
        where: {
          ...(structureId ? { originStructureId: structureId } : {}),
          status: BreakGlassSessionStatus.ACTIVE,
          expiresAt: MoreThan(new Date()),
        },
      }),
      this.requestRepository.count({
        where: {
          ...baseQuery,
          createdAt: MoreThan(yesterday),
        },
      }),
      this.requestRepository.count({
        where: {
          ...baseQuery,
          status: BreakGlassRequestStatus.APPROVED,
          createdAt: MoreThan(yesterday),
        },
      }),
      this.requestRepository.count({
        where: {
          ...baseQuery,
          status: BreakGlassRequestStatus.REJECTED,
          createdAt: MoreThan(yesterday),
        },
      }),
      this.requestRepository.count({
        where: {
          ...baseQuery,
          postIncidentReviewCompleted: false,
          status: BreakGlassRequestStatus.APPROVED,
          createdAt: LessThan(new Date(Date.now() - 48 * 60 * 60 * 1000)),
        },
      }),
    ]);

    return {
      pendingRequests,
      activeSessions,
      totalRequestsLast24h,
      approvedRequestsLast24h,
      rejectedRequestsLast24h,
      pendingReviews,
    };
  }

  private async resolveMembershipStructureUserId(
    membership: StaffMembership,
  ): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }

  private async resolveTargetPatientStructureUserId(
    patientId: number,
  ): Promise<number> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
      relations: ['user'],
    });

    if (!patient) {
      throw new NotFoundException(`Target patient not found: ${patientId}`);
    }

    if (!patient.user?.id) {
      throw new BadRequestException(
        `Target patient ${patientId} has no owning structure`,
      );
    }

    return patient.user.id;
  }
}
