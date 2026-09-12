import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Request,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import {
  ADMIN_ONLY_ROLES,
  CLINICAL_READ_ROLES,
  MEDICAL_DIRECTION_ROLES,
} from '../staff/permissions/role-groups';
import {
  BreakGlassService,
  CreateBreakGlassRequestDto,
  ApproveBreakGlassRequestDto,
  RejectBreakGlassRequestDto,
  RevokeBreakGlassSessionDto,
} from './break-glass.service';
import {
  BreakGlassRequest,
  BreakGlassReason,
} from './entities/break-glass-request.entity';
import { BreakGlassSession } from './entities/break-glass-session.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Controller: BreakGlassController
 *
 * Endpoints REST API pour gérer le workflow break-glass:
 * - POST /break-glass/requests — Créer une demande d'accès d'urgence
 * - GET  /break-glass/requests/pending — Lister les demandes en attente
 * - POST /break-glass/requests/:id/approve — Approuver une demande
 * - POST /break-glass/requests/:id/reject — Rejeter une demande
 * - GET  /break-glass/sessions/active — Lister les sessions actives
 * - GET  /break-glass/sessions/my-session — Récupérer ma session active
 * - POST /break-glass/sessions/:id/revoke — Révoquer une session
 * - GET  /break-glass/statistics — Statistiques break-glass
 *
 * Security:
 * - Tous les endpoints nécessitent JWT authentification
 * - Les approbations nécessitent des privilèges élevés (TODO: role guard)
 * - Audit trail complet via AuditService (forensic-grade Phase 2)
 *
 * Compliance:
 * - HIPAA 164.312(a)(2)(ii) — Emergency Access Procedure
 * - RGPD Article 9(2)(c) — Intérêts vitaux
 */

@Controller('break-glass')
@UseStaffGuards()
export class BreakGlassController {
  constructor(private readonly breakGlassService: BreakGlassService) {}

  // ========================================
  // REQUEST MANAGEMENT
  // ========================================

  /**
   * POST /break-glass/requests
   *
   * Créer une demande d'accès break-glass
   */
  @Post('requests')
  @HttpCode(HttpStatus.CREATED)
  @RequiredRoles(...CLINICAL_READ_ROLES)
  async createRequest(
    @Request() req: any,
    @Body() dto: CreateBreakGlassRequestDto,
  ): Promise<BreakGlassRequest> {
    const membership = req.user.membership; // Membership injecté par JWT guard

    // Enrichir avec metadata de la requête
    const enrichedDto = {
      ...dto,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    return this.breakGlassService.createRequest(membership, enrichedDto);
  }

  /**
   * GET /break-glass/requests/pending
   *
   * Lister les demandes en attente d'approbation
   *
   * Query params:
   * - structureId (optional): Filtrer par structure
   */
  @Get('requests/pending')
  @RequiredRoles(...MEDICAL_DIRECTION_ROLES)
  async getPendingRequests(
    @Request() req: any,
    @Query('structureId') structureId?: string,
  ): Promise<BreakGlassRequest[]> {
    const parsedStructureId = structureId
      ? parseInt(structureId, 10)
      : undefined;

    // TODO: Vérifier que l'utilisateur a le droit de voir les demandes de cette structure
    // (ou utiliser automatiquement req.user.userId comme structureId)

    return this.breakGlassService.getPendingRequests(parsedStructureId);
  }

  /**
   * POST /break-glass/requests/:id/approve
   *
   * Approuver une demande break-glass
   *
   * TODO: Ajouter un RoleGuard pour restreindre aux senior doctors et admins
   */
  @Post('requests/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequiredRoles(...MEDICAL_DIRECTION_ROLES)
  async approveRequest(
    @Request() req: any,
    @Param('id') requestId: string,
    @Body() body: { approvalNotes?: string; grantedDurationMinutes?: number },
  ): Promise<{ request: BreakGlassRequest; session: BreakGlassSession }> {
    const membership = req.user.membership;

    const dto: ApproveBreakGlassRequestDto = {
      requestId,
      approvalNotes: body.approvalNotes,
      grantedDurationMinutes: body.grantedDurationMinutes,
    };

    return this.breakGlassService.approveRequest(membership, dto);
  }

  /**
   * POST /break-glass/requests/:id/reject
   *
   * Rejeter une demande break-glass
   *
   * TODO: Ajouter un RoleGuard pour restreindre aux senior doctors et admins
   */
  @Post('requests/:id/reject')
  @HttpCode(HttpStatus.OK)
  @RequiredRoles(...MEDICAL_DIRECTION_ROLES)
  async rejectRequest(
    @Request() req: any,
    @Param('id') requestId: string,
    @Body() body: { rejectionReason: string },
  ): Promise<BreakGlassRequest> {
    const membership = req.user.membership;

    const dto: RejectBreakGlassRequestDto = {
      requestId,
      rejectionReason: body.rejectionReason,
    };

    return this.breakGlassService.rejectRequest(membership, dto);
  }

  // ========================================
  // SESSION MANAGEMENT
  // ========================================

  /**
   * GET /break-glass/sessions/active
   *
   * Lister toutes les sessions break-glass actives
   *
   * Query params:
   * - structureId (optional): Filtrer par structure
   *
   * TODO: Restreindre aux admins et security officers
   */
  @Get('sessions/active')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  async getActiveSessions(
    @Request() req: any,
    @Query('structureId') structureId?: string,
  ): Promise<BreakGlassSession[]> {
    const parsedStructureId = structureId
      ? parseInt(structureId, 10)
      : undefined;

    return this.breakGlassService.getActiveSessions(parsedStructureId);
  }

  /**
   * GET /break-glass/sessions/my-session
   *
   * Récupérer la session break-glass active de l'utilisateur courant
   */
  @Get('sessions/my-session')
  async getMySession(@Request() req: any): Promise<BreakGlassSession | null> {
    const membershipId = req.user.membershipId;

    return this.breakGlassService.getActiveSession(membershipId);
  }

  /**
   * POST /break-glass/sessions/:id/revoke
   *
   * Révoquer manuellement une session break-glass
   *
   * TODO: Restreindre aux admins, security officers, et le staff member lui-même
   */
  @Post('sessions/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  async revokeSession(
    @Request() req: any,
    @Param('id') sessionId: string,
    @Body() body: { revocationReason: string },
  ): Promise<BreakGlassSession> {
    const membership = req.user.membership;

    const dto: RevokeBreakGlassSessionDto = {
      sessionId,
      revocationReason: body.revocationReason,
    };

    return this.breakGlassService.revokeSession(membership, dto);
  }

  // ========================================
  // MONITORING & REPORTING
  // ========================================

  /**
   * GET /break-glass/statistics
   *
   * Statistiques break-glass pour monitoring et dashboard
   *
   * Query params:
   * - structureId (optional): Filtrer par structure
   */
  @Get('statistics')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  async getStatistics(
    @Request() req: any,
    @Query('structureId') structureId?: string,
  ): Promise<{
    pendingRequests: number;
    activeSessions: number;
    totalRequestsLast24h: number;
    approvedRequestsLast24h: number;
    rejectedRequestsLast24h: number;
    pendingReviews: number;
  }> {
    const parsedStructureId = structureId
      ? parseInt(structureId, 10)
      : undefined;

    return this.breakGlassService.getStatistics(parsedStructureId);
  }

  /**
   * GET /break-glass/reasons
   *
   * Lister les raisons break-glass disponibles (pour UI dropdown)
   */
  @Get('reasons')
  getBreakGlassReasons(): { value: string; label: string }[] {
    return [
      {
        value: BreakGlassReason.MEDICAL_EMERGENCY,
        label: 'Urgence médicale vitale',
      },
      {
        value: BreakGlassReason.INTER_HOSPITAL_TRANSFER,
        label: 'Transfert inter-hospitalier',
      },
      {
        value: BreakGlassReason.PATIENT_UNCONSCIOUS,
        label: 'Patient inconscient sans identification',
      },
      {
        value: BreakGlassReason.CRITICAL_CARE,
        label: 'Soins critiques immédiats',
      },
      {
        value: BreakGlassReason.MASS_CASUALTY,
        label: 'Incident à victimes multiples',
      },
      {
        value: BreakGlassReason.NATURAL_DISASTER,
        label: 'Catastrophe naturelle',
      },
      {
        value: BreakGlassReason.OTHER_EMERGENCY,
        label: 'Autre urgence (justification requise)',
      },
    ];
  }
}
