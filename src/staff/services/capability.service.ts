import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  Capability,
  CatalogueDomain,
  MembershipCapability,
} from '../entities/membership-capability.entity';
import { RoleScope, StaffRole } from '../entities/membership-role.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import {
  catalogueCapability,
  CatalogueCapabilityKind,
  defaultCapabilitiesForRoles,
  resolveCapabilities,
} from '../permissions/capabilities';
import { PRICE_VIEW_ROLES } from '../permissions/role-groups';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

export interface GrantCapabilityDto {
  membershipId: string;
  capability: Capability;
  /** Structure de l'acteur : le membership cible doit y appartenir. */
  structureId?: string;
  scope?: RoleScope;
  departmentId?: number;
  maxAmount?: number;
  currency?: string;
  validFrom?: Date;
  validTo?: Date;
  grantedBy: string;
  reason?: string;
}

/**
 * 🎚️ CapabilityService — résolution et gestion des habilitations bornées.
 *
 * Capacités effectives = capacités de rôle ∪ habilitations explicites actives.
 * SUPER_ADMIN bypass.
 */
@Injectable()
export class CapabilityService {
  private readonly logger = new Logger(CapabilityService.name);

  constructor(
    @InjectRepository(MembershipCapability)
    private readonly capabilityRepo: Repository<MembershipCapability>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async getActiveGrants(
    membershipId: string,
    structureId?: string,
  ): Promise<MembershipCapability[]> {
    // ✅ SÉCURITÉ: vérifier l'appartenance à la structure quand fournie.
    if (structureId) {
      const owner = await this.membershipRepo.findOne({
        where: { id: membershipId, deletedAt: IsNull() },
      });
      if (!owner || owner.structureId !== structureId) {
        throw new ForbiddenException(
          "Vous ne pouvez consulter que les habilitations de votre structure",
        );
      }
    }
    const now = new Date();
    const grants = await this.capabilityRepo.find({
      where: { membershipId, isRevoked: false },
      order: { createdAt: 'DESC' },
    });
    return grants.filter(
      (g) =>
        g.validFrom <= now && (!g.validTo || g.validTo > now),
    );
  }

  private rolesOf(membership: StaffMembership): StaffRole[] {
    const roles =
      typeof (membership as any).getActiveRoles === 'function'
        ? (membership as any).getActiveRoles()
        : membership.roles ?? [];
    return roles.map((r: any) => r.role as StaffRole);
  }

  async resolveForMembership(
    membership: StaffMembership,
  ): Promise<Set<Capability>> {
    const roles = this.rolesOf(membership);
    const grants = await this.getActiveGrants(membership.id);
    return resolveCapabilities(roles, grants);
  }

  async hasCapability(
    membership: StaffMembership,
    capability: Capability | Capability[],
  ): Promise<boolean> {
    const roles = this.rolesOf(membership);
    if (roles.includes(StaffRole.SUPER_ADMIN)) return true;
    const effective = await this.resolveForMembership(membership);
    const list = Array.isArray(capability) ? capability : [capability];
    return list.some((cap) => effective.has(cap));
  }

  async hasCatalogueCapability(
    membership: StaffMembership,
    domain: CatalogueDomain,
    kind: CatalogueCapabilityKind,
  ): Promise<boolean> {
    const cap = catalogueCapability(domain, kind);
    if (!cap) return false;
    return this.hasCapability(membership, cap);
  }

  /** Visibilité des prix (masquage de champs) selon les rôles. */
  hasPriceView(roles: StaffRole[]): boolean {
    if (roles.includes(StaffRole.SUPER_ADMIN)) return true;
    return roles.some((r) => PRICE_VIEW_ROLES.includes(r));
  }

  /** Capacités par défaut d'un rôle (sans requête DB). */
  defaultsForRoles(roles: StaffRole[]): Capability[] {
    return Array.from(defaultCapabilitiesForRoles(roles));
  }

  /** Capacités effectives (rôle ∪ habilitations actives) — pour l'UI. */
  async getEffectiveCapabilities(
    membership: StaffMembership,
  ): Promise<Capability[]> {
    const set = await this.resolveForMembership(membership);
    return Array.from(set);
  }

  async grant(dto: GrantCapabilityDto): Promise<MembershipCapability> {
    const membership = await this.membershipRepo.findOne({
      where: { id: dto.membershipId, deletedAt: IsNull() },
    });
    if (!membership) {
      throw new NotFoundException(`Membership ${dto.membershipId} introuvable`);
    }

    // 🔐 Cloisonnement : on n'octroie que dans SA structure
    if (dto.structureId && membership.structureId !== dto.structureId) {
      throw new ForbiddenException(
        "Vous ne pouvez accorder des habilitations que dans votre structure",
      );
    }

    const entity = this.capabilityRepo.create({
      membershipId: dto.membershipId,
      capability: dto.capability,
      scope: dto.scope ?? RoleScope.DEPARTMENT,
      departmentId: dto.departmentId ?? membership.departmentId ?? undefined,
      maxAmount: dto.maxAmount,
      currency: dto.currency,
      validFrom: dto.validFrom ?? new Date(),
      validTo: dto.validTo,
      grantedBy: dto.grantedBy,
      reason: dto.reason,
    });
    const saved = await this.capabilityRepo.save(entity);

    await this.safeAudit('CREATE', saved.id, dto.grantedBy, {
      membershipId: dto.membershipId,
      capability: dto.capability,
      scope: saved.scope,
      departmentId: saved.departmentId,
      maxAmount: dto.maxAmount,
      reason: dto.reason,
    });

    this.logger.log(
      `Capacité ${dto.capability} accordée au membership ${dto.membershipId}`,
    );
    return saved;
  }

  async revoke(
    capabilityId: string,
    revokedBy: string,
    reason?: string,
    structureId?: string,
  ): Promise<MembershipCapability> {
    const capability = await this.capabilityRepo.findOne({
      where: { id: capabilityId },
    });
    if (!capability) {
      throw new NotFoundException(`Capacité ${capabilityId} introuvable`);
    }
    // ✅ SÉCURITÉ: on ne révoque que dans SA structure.
    if (structureId) {
      const owner = await this.membershipRepo.findOne({
        where: { id: capability.membershipId, deletedAt: IsNull() },
      });
      if (!owner || owner.structureId !== structureId) {
        throw new ForbiddenException(
          "Vous ne pouvez révoquer que les habilitations de votre structure",
        );
      }
    }
    capability.isRevoked = true;
    capability.revokedBy = revokedBy;
    capability.revokedAt = new Date();
    const saved = await this.capabilityRepo.save(capability);

    await this.safeAudit('DELETE', capabilityId, revokedBy, {
      membershipId: capability.membershipId,
      capability: capability.capability,
      reason,
    });
    return saved;
  }

  private async safeAudit(
    action: 'CREATE' | 'DELETE',
    resourceId: string,
    identityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.auditService) return;
    try {
      await this.auditService.logAsync({
        action: AuditAction[action],
        resourceType: AuditResourceType.STAFF,
        resourceId,
        identityId,
        endpoint: '/staff/capabilities',
        httpMethod: 'POST',
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Audit capacité échoué: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
