import {
  Injectable,
  Logger,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import {
  RoleChangeRequest,
  RoleChangeRisk,
  RoleChangeStatus,
  RoleChangeType,
} from '../entities/role-change-request.entity';
import {
  canInviteRoles,
  canRevokeRole,
  getActorMaxLevel,
  ROLE_CHANGE_DELAY_DAYS,
  ROLE_PRIVILEGE_LEVEL,
} from '../permissions/role-groups';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

export interface RequestRoleChangeDto {
  membershipId: string;
  type: RoleChangeType;
  currentRole?: StaffRole;
  requestedRole?: StaffRole;
  reason: string;
  /** Sécurité (compromission/départ) → application immédiate, tracée */
  isSecurity?: boolean;
  requestedBy: string;
  requesterMembership: StaffMembership;
}

/**
 * 🔁 RoleChangeWorkflowService
 *
 * Applique la règle « on ne change pas un rôle du jour au lendemain » :
 * - Promotion : préavis 4 jours.
 * - Rétrogradation / révocation : préavis 3 jours.
 * - Onboarding (aucun rôle courant) ou sécurité : immédiat.
 *
 * La demande reste PENDING, est annulable pendant le préavis, puis appliquée
 * automatiquement par le cron `applyDueChanges`.
 */
@Injectable()
export class RoleChangeWorkflowService {
  private readonly logger = new Logger(RoleChangeWorkflowService.name);

  constructor(
    @InjectRepository(RoleChangeRequest)
    private readonly requestRepo: Repository<RoleChangeRequest>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepo: Repository<MembershipRole>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private actorRolesOf(requester?: StaffMembership): StaffRole[] {
    const roles =
      typeof requester?.getActiveRoles === 'function'
        ? requester.getActiveRoles()
        : [];
    return roles.map((r) => r.role);
  }

  private computeDelayDays(dto: RequestRoleChangeDto): number {
    if (dto.isSecurity) return ROLE_CHANGE_DELAY_DAYS.SECURITY;
    // Onboarding : aucune rôle courant → immédiat
    if (!dto.currentRole && dto.type === RoleChangeType.ASSIGN) {
      return ROLE_CHANGE_DELAY_DAYS.ONBOARDING;
    }
    const currentLevel = dto.currentRole
      ? ROLE_PRIVILEGE_LEVEL[dto.currentRole] ?? 0
      : 0;
    const requestedLevel = dto.requestedRole
      ? ROLE_PRIVILEGE_LEVEL[dto.requestedRole] ?? 0
      : 0;
    return requestedLevel > currentLevel
      ? ROLE_CHANGE_DELAY_DAYS.PRIVILEGE_INCREASE
      : ROLE_CHANGE_DELAY_DAYS.REVOKE_OR_DEMOTE;
  }

  private assertAuthority(dto: RequestRoleChangeDto): void {
    const actorRoles = this.actorRolesOf(dto.requesterMembership);
    if (actorRoles.includes(StaffRole.SUPER_ADMIN)) return;

    if (dto.requestedRole) {
      const assignCheck = canInviteRoles(actorRoles, [dto.requestedRole]);
      if (!assignCheck.allowed) {
        throw new ForbiddenException(
          `Vous ne pouvez pas attribuer le rôle ${dto.requestedRole}.`,
        );
      }
    }
    if (dto.currentRole) {
      const revokeCheck = canRevokeRole(actorRoles, dto.currentRole);
      if (!revokeCheck.allowed) {
        throw new ForbiddenException(revokeCheck.reason);
      }
    }
  }

  async requestChange(
    dto: RequestRoleChangeDto,
  ): Promise<RoleChangeRequest> {
    const membership = await this.membershipRepo.findOne({
      where: { id: dto.membershipId, deletedAt: IsNull() },
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }
    if (
      dto.requesterMembership?.structureId &&
      membership.structureId !== dto.requesterMembership.structureId
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier les rôles que dans votre propre structure',
      );
    }
    if (
      dto.requestedRole === StaffRole.SUPER_ADMIN ||
      dto.currentRole === StaffRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Le rôle SUPER_ADMIN ne peut pas être modifié via ce workflow',
      );
    }

    this.assertAuthority(dto);

    const delayDays = this.computeDelayDays(dto);
    const effectiveAt = new Date(Date.now() + delayDays * 24 * 60 * 60 * 1000);
    const risk =
      getActorMaxLevel([dto.requestedRole ?? dto.currentRole ?? StaffRole.CAISSIER]) >= 8
        ? RoleChangeRisk.SENSITIVE
        : RoleChangeRisk.NORMAL;

    const request = this.requestRepo.create({
      structureId: membership.structureId,
      membershipId: dto.membershipId,
      type: dto.type,
      currentRole: dto.currentRole,
      requestedRole: dto.requestedRole,
      risk,
      status: RoleChangeStatus.PENDING,
      requestedBy: dto.requestedBy,
      requestedAt: new Date(),
      reason: dto.reason,
      effectiveAt,
      isSecurity: Boolean(dto.isSecurity),
    });

    const saved = await this.requestRepo.save(request);

    await this.safeAudit(
      dto.isSecurity || delayDays === 0
        ? AuditAction.UPDATE
        : AuditAction.CREATE,
      saved.id,
      dto.requestedBy,
      {
        workflow: 'ROLE_CHANGE_REQUEST',
        type: dto.type,
        currentRole: dto.currentRole,
        requestedRole: dto.requestedRole,
        delayDays,
        effectiveAt,
        isSecurity: Boolean(dto.isSecurity),
        reason: dto.reason,
      },
    );

    // Préavis nul → application immédiate
    if (delayDays === 0) {
      await this.applyChange(saved, Boolean(dto.isSecurity));
    }

    return saved;
  }

  async approve(
    requestId: string,
    approverMembership: StaffMembership,
    approverIdentityId: string,
  ): Promise<RoleChangeRequest> {
    const request = await this.getRequest(requestId);
    // ✅ SÉCURITÉ: un approbateur ne peut traiter que les demandes de SA structure.
    if (approverMembership.structureId !== request.structureId) {
      throw new ForbiddenException(
        'Vous ne pouvez approuver que les demandes de votre propre structure',
      );
    }
    if (request.status !== RoleChangeStatus.PENDING) {
      throw new BadRequestException(
        `Demande non approuvable (statut ${request.status})`,
      );
    }
    const approverLevel = getActorMaxLevel(
      this.actorRolesOf(approverMembership),
    );
    const targetLevel = Math.max(
      request.requestedRole ? ROLE_PRIVILEGE_LEVEL[request.requestedRole] ?? 0 : 0,
      request.currentRole ? ROLE_PRIVILEGE_LEVEL[request.currentRole] ?? 0 : 0,
    );
    if (approverLevel <= targetLevel) {
      throw new ForbiddenException(
        'Votre niveau est insuffisant pour approuver ce changement',
      );
    }
    request.status = RoleChangeStatus.APPROVED;
    request.approvedBy = approverIdentityId;
    request.approvedAt = new Date();
    const saved = await this.requestRepo.save(request);
    await this.safeAudit(AuditAction.VALIDATE, saved.id, approverIdentityId, {
      workflow: 'ROLE_CHANGE_APPROVED',
    });
    return saved;
  }

  async cancel(
    requestId: string,
    cancelledBy: string,
    reason?: string,
    structureId?: string,
  ): Promise<RoleChangeRequest> {
    const request = await this.getRequest(requestId);
    // ✅ SÉCURITÉ: un annulateur ne peut traiter que les demandes de SA structure.
    if (structureId && request.structureId !== structureId) {
      throw new ForbiddenException(
        'Vous ne pouvez annuler que les demandes de votre propre structure',
      );
    }
    if (request.status !== RoleChangeStatus.PENDING) {
      throw new BadRequestException(
        `Demande non annulable (statut ${request.status})`,
      );
    }
    request.status = RoleChangeStatus.CANCELLED;
    request.cancelledBy = cancelledBy;
    request.cancelledAt = new Date();
    request.cancelReason = reason;
    const saved = await this.requestRepo.save(request);
    await this.safeAudit(AuditAction.UPDATE, saved.id, cancelledBy, {
      workflow: 'ROLE_CHANGE_CANCELLED',
      reason,
    });
    return saved;
  }

  /** Application immédiate exceptionnelle (urgence sécurité), tracée. */
  async forceImmediate(
    requestId: string,
    forcedBy: string,
    reason: string,
  ): Promise<RoleChangeRequest> {
    const request = await this.getRequest(requestId);
    if (
      request.status === RoleChangeStatus.EFFECTIVE ||
      request.status === RoleChangeStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Demande déjà finalisée (statut ${request.status})`,
      );
    }
    request.isSecurity = true;
    const saved = await this.requestRepo.save(request);
    await this.applyChange(saved, true);
    await this.safeAudit(AuditAction.UPDATE, saved.id, forcedBy, {
      workflow: 'ROLE_CHANGE_FORCED',
      reason,
    });
    return saved;
  }

  async listPending(structureId: string): Promise<RoleChangeRequest[]> {
    return this.requestRepo.find({
      where: { structureId, status: RoleChangeStatus.PENDING },
      order: { effectiveAt: 'ASC' },
    });
  }

  /** ✅ Cron horaire : applique les changements dont le préavis est écoulé. */
  @Cron(CronExpression.EVERY_HOUR)
  async applyDueChanges(): Promise<number> {
    let applied = 0;
    try {
      const due = await this.requestRepo.find({
        where: {
          status: RoleChangeStatus.PENDING,
        },
        order: { effectiveAt: 'ASC' },
        take: 200,
      });
      const now = new Date();
      for (const request of due) {
        if (request.effectiveAt > now) continue;
        await this.applyChange(request, request.isSecurity);
        applied++;
      }
      if (applied > 0) {
        this.logger.log(`${applied} changement(s) de rôle appliqué(s)`);
      }
    } catch (error) {
      this.logger.error(
        `Échec application des changements de rôle: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    return applied;
  }

  private async applyChange(
    request: RoleChangeRequest,
    forced: boolean,
  ): Promise<void> {
    if (
      request.status === RoleChangeStatus.EFFECTIVE ||
      request.status === RoleChangeStatus.CANCELLED
    ) {
      return;
    }

    // Suppression physique de l'ancien rôle (règle : un seul rôle actif)
    await this.roleRepo.delete({ membershipId: request.membershipId });

    if (
      request.requestedRole &&
      request.type !== RoleChangeType.REVOKE
    ) {
      const newRole = this.roleRepo.create({
        membershipId: request.membershipId,
        role: request.requestedRole,
        scope: RoleScope.GLOBAL,
        validFrom: new Date(),
        assignedBy: request.requestedBy,
        assignedAt: new Date(),
        assignmentReason: request.reason,
      });
      await this.roleRepo.save(newRole);
    }

    request.status = forced
      ? RoleChangeStatus.FORCED
      : RoleChangeStatus.EFFECTIVE;
    request.appliedAt = new Date();
    await this.requestRepo.save(request);

    await this.safeAudit(AuditAction.UPDATE, request.id, request.requestedBy, {
      workflow: 'ROLE_CHANGE_APPLIED',
      status: request.status,
      membershipId: request.membershipId,
      requestedRole: request.requestedRole,
    });
  }

  private async getRequest(id: string): Promise<RoleChangeRequest> {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) {
      throw new NotFoundException('Demande de changement introuvable');
    }
    return request;
  }

  private async safeAudit(
    action: AuditAction,
    resourceId: string,
    identityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.auditService) return;
    try {
      await this.auditService.logAsync({
        action,
        resourceType: AuditResourceType.STAFF,
        resourceId,
        identityId,
        endpoint: '/staff/role-change',
        httpMethod: 'POST',
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Audit changement de rôle échoué: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
