import {
  Injectable,
  ConflictException,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffMembership } from '../entities/staff-membership.entity';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

/**
 * MembershipRoleService - Enforces single active role per membership
 *
 * ✅ CORRECTION #4: SINGLE ACTIVE ROLE PER MEMBERSHIP
 *
 * CRITICAL RULE:
 * - One membership = ONE active role at a time (STRICT ENFORCEMENT)
 * - Cannot assign 2 roles that are active simultaneously
 * - You MUST revoke old role BEFORE assigning new one
 * - Frontend must disable multi-select role assignment
 * - Backend validates and throws 409 CONFLICT if violated
 *
 * Scenarios:
 * ✅ Dr Martin: Assign MEDECIN_SIMPLE → OK
 * ✅ Change Dr Martin: Revoke MEDECIN_SIMPLE, assign MEDECIN_CHEF → OK (2 separate operations)
 * ✅ Dr Martin: 1 active MEDECIN + 1 pending future role with gap → OK (no overlap)
 * ❌ Dr Martin: MEDECIN_SIMPLE + MEDECIN_CHEF (both active now) → 409 CONFLICT
 * ❌ Dr Martin: 2 future roles overlapping → 409 CONFLICT
 *
 * IMPLEMENTATION:
 * - Service validates strictly before create
 * - DB constraints ensure uniqueness
 * - Throws 409 CONFLICT if ANY active role overlap detected
 * - Audit trail for all assignments/revocations
 * - Frontend must implement single-select UI
 */
@Injectable()
export class MembershipRoleService {
  private readonly logger = new Logger(MembershipRoleService.name);

  constructor(
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepository: Repository<MembershipRole>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Assign a role to a membership
   *
   * Validates:
   * - No other active role exists
   * - Membership is not deleted
   * - Dates are valid
   *
   * Throws:
   * - 409 if another active role exists
   * - 404 if membership not found
   */
  async assignRole(dto: {
    membershipId: string;
    role: StaffRole;
    validFrom?: Date;
    validTo?: Date;
    scope?: 'GLOBAL' | 'DEPARTMENT' | 'TEMPORARY' | 'PROJECT';
    departmentId?: number;
    projectName?: string;
    assignedBy: string;
    reason?: string;
  }): Promise<MembershipRole> {
    const {
      membershipId,
      role,
      validFrom = new Date(),
      validTo,
      scope = 'GLOBAL',
      departmentId,
      projectName,
      assignedBy,
      reason,
    } = dto;

    this.logger.log(`Assigning role ${role} to membership ${membershipId}`);

    // ✅ Membership exists and not deleted
    const membership = await this.membershipRepository.findOne({
      where: { id: membershipId },
    });

    if (!membership) {
      throw new NotFoundException(`Membership ${membershipId} not found`);
    }

    if (membership.isDeleted()) {
      throw new BadRequestException('Membership has been deleted');
    }

    // ✅ Validate date range
    if (validTo && validFrom && validTo <= validFrom) {
      throw new BadRequestException(
        'Invalid date range: validTo must be after validFrom',
      );
    }

    // ✅ CORRECTION #4: STRICT validation - check for ANY overlapping active roles
    const allActiveRoles = await this.validateSingleActiveRole(membershipId);

    // If there's already an active role, check for overlap
    if (allActiveRoles.length > 0) {
      const conflictingRole = allActiveRoles[0];

      if (conflictingRole) {
        // 🔍 Check if they overlap in time
        const overlap = this.doRolesOverlap(
          { validFrom, validTo },
          {
            validFrom: conflictingRole.validFrom,
            validTo: conflictingRole.validTo,
          },
        );

        if (overlap) {
          throw new ConflictException(
            `Role conflict: Membership already has active role ${conflictingRole.role} ` +
              `(valid ${conflictingRole.validFrom.toISOString()} to ` +
              `${conflictingRole.validTo?.toISOString() || 'indefinite'}). ` +
              `Cannot assign ${role} with overlapping time window ` +
              `(${validFrom.toISOString()} to ${validTo?.toISOString() || 'indefinite'}). ` +
              `Revoke the existing role first.`,
          );
        }
      }
    }

    // Additional safety check: Look for non-revoked roles that haven't started yet
    // but would overlap with this one
    const futureRoles = await this.roleRepository.find({
      where: { membershipId },
    });

    for (const existingRole of futureRoles) {
      if (existingRole.isRevoked) continue;

      const wouldOverlap = this.doRolesOverlap(
        { validFrom, validTo },
        {
          validFrom: existingRole.validFrom,
          validTo: existingRole.validTo,
        },
      );

      if (wouldOverlap) {
        throw new ConflictException(
          `Time window overlap: Cannot assign ${role} ` +
            `(${validFrom.toISOString()} to ${validTo?.toISOString() || 'indefinite'}) ` +
            `- membership already has role ${existingRole.role} ` +
            `with overlapping validity window. Revoke first.`,
        );
      }
    }

    // ✅ CREATE role
    const membershipRole = new MembershipRole();
    membershipRole.membershipId = membershipId;
    membershipRole.role = role;
    membershipRole.validFrom = validFrom;
    membershipRole.validTo = validTo;
    membershipRole.scope = scope as any;
    if (
      scope === RoleScope.DEPARTMENT ||
      scope === RoleScope.TEMPORARY ||
      scope === RoleScope.PROJECT
    ) {
      const resolvedDepartmentId = departmentId ?? membership.departmentId;
      if (!resolvedDepartmentId) {
        throw new BadRequestException(
          `departmentId is required for ${scope} scope`,
        );
      }
      membershipRole.departmentId = resolvedDepartmentId;
    }
    membershipRole.projectName = scope === 'PROJECT' ? projectName : undefined;
    membershipRole.assignedBy = assignedBy;
    membershipRole.assignmentReason = reason;

    const saved = await this.roleRepository.save(membershipRole);

    this.logger.log(
      `Role ${role} assigned to membership ${membershipId}, expires ${validTo?.toISOString() || 'never'}`,
    );

    // ✅ AUDIT
    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.STAFF,
      resourceId: saved.id,
      identityId: assignedBy,
      endpoint: '/staff/assign-role',
      httpMethod: 'POST',
      metadata: {
        membershipId,
        role,
        validFrom,
        validTo,
        scope,
      },
    });

    return saved;
  }

  /**
   * Revoke an active role (soft delete)
   *
   * Throws:
   * - 404 if role not found
   * - 400 if role already revoked
   */
  async revokeRole(dto: {
    roleId: string;
    revokedBy: string;
    reason?: string;
  }): Promise<MembershipRole> {
    const { roleId, revokedBy, reason } = dto;

    this.logger.log(`Revoking role ${roleId}`);

    const role = await this.roleRepository.findOne({
      where: { id: roleId },
    });

    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found`);
    }

    if (role.isRevoked) {
      throw new BadRequestException('Role already revoked');
    }

    // ✅ Soft delete
    role.isRevoked = true;
    role.revokedAt = new Date();
    role.revokedBy = revokedBy;
    role.revocationReason = reason;

    const saved = await this.roleRepository.save(role);

    this.logger.log(
      `Role ${role.role} revoked from membership ${role.membershipId}`,
    );

    // ✅ AUDIT
    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.STAFF,
      resourceId: roleId,
      identityId: revokedBy,
      endpoint: '/staff/revoke-role',
      httpMethod: 'POST',
      metadata: {
        membershipId: role.membershipId,
        role: role.role,
        reason,
      },
    });

    return saved;
  }

  /**
   * ✅ CORRECTION #4: Validate single active role constraint
   *
   * Returns currently active roles for a membership.
   * If more than 1 active role found, logs error and throws.
   *
   * INVARIANT:
   * - Should ALWAYS return 0 or 1 active role
   * - If returns > 1, DB is in inconsistent state
   */
  private async validateSingleActiveRole(
    membershipId: string,
  ): Promise<MembershipRole[]> {
    const activeRoles = await this.getActiveRoles(membershipId);

    if (activeRoles.length > 1) {
      this.logger.error(
        `🚨 DATABASE INTEGRITY ERROR: Membership ${membershipId} has ${activeRoles.length} active roles! ` +
          `Roles: ${activeRoles.map((r) => r.role).join(', ')}. ` +
          `This violates the single-active-role constraint.`,
      );

      throw new ConflictException(
        `Database integrity error: membership has multiple active roles. ` +
          `Contact support. (Membership: ${membershipId})`,
      );
    }

    return activeRoles;
  }

  /**
   * Get all active roles for a membership
   *
   * Filters:
   * - isRevoked = false
   * - validFrom <= now
   * - validTo = null OR validTo >= now
   *
   * ✅ CORRECTION #4: Should never return > 1 active role
   */
  async getActiveRoles(membershipId: string): Promise<MembershipRole[]> {
    const membership = await this.membershipRepository.findOne({
      where: { id: membershipId },
      relations: ['roles'],
    });

    if (!membership) {
      throw new NotFoundException(`Membership ${membershipId} not found`);
    }

    if (!membership.roles) {
      return [];
    }

    const now = new Date();

    return membership.roles.filter((role) => {
      if (role.isRevoked) return false;
      if (role.validFrom > now) return false;
      if (role.validTo && role.validTo < now) return false;
      return true;
    });
  }

  /**
   * Get primary (highest priority) active role
   *
   * Uses role hierarchy:
   * 10: ADMIN_HOPITAL
   * 9: MEDECIN_DIRECTEUR
   * 8: MEDECIN_CHEF_SERVICE
   * 7: MEDECIN_SUPERVISEUR
   * 6: INFIRMIER_CHEF
   * etc.
   */
  async getPrimaryRole(membershipId: string): Promise<MembershipRole | null> {
    const active = await this.getActiveRoles(membershipId);

    if (active.length === 0) return null;

    const priority: Record<StaffRole, number> = {
      [StaffRole.SUPER_ADMIN]: 12,
      [StaffRole.ADMIN_HOPITAL]: 10,
      [StaffRole.MEDECIN_DIRECTEUR]: 11,
      [StaffRole.MEDECIN_CHEF_SERVICE]: 8,
      [StaffRole.MEDECIN_SUPERVISEUR]: 7,
      [StaffRole.INFIRMIER_CHEF]: 6,
      [StaffRole.INFIRMIER_SUPERVISEUR]: 5,
      [StaffRole.PHARMACIEN]: 5,
      [StaffRole.ADMIN_PHARMACIE]: 8,
      [StaffRole.ADMIN_LABO_IMAGERIE]: 8,
      [StaffRole.ADMIN_ACTES_CHIRURGICAUX]: 8,
      [StaffRole.COMPTABLE]: 4,
      [StaffRole.MEDECIN_SIMPLE]: 4,
      [StaffRole.INFIRMIER_SIMPLE]: 3,
      [StaffRole.LABORANTIN]: 3,
      [StaffRole.TECHNICIEN_LABO]: 3,
      [StaffRole.TECHNICIEN_IMAGERIE]: 3,
      [StaffRole.INFORMATICIEN]: 4,
      [StaffRole.SECRETAIRE]: 2,
      [StaffRole.RECEPTIONNISTE]: 2,
      [StaffRole.CAISSIER]: 2,
      [StaffRole.AIDE_SOIGNANT]: 2,
      [StaffRole.MEDECIN_STAGIAIRE]: 1,
      [StaffRole.INFIRMIER_STAGIAIRE]: 1,
    };

    return active.reduce((primary, current) => {
      const currentPriority = priority[current.role] ?? 0;
      const primaryPriority = priority[primary.role] ?? 0;
      return currentPriority > primaryPriority ? current : primary;
    });
  }

  /**
   * Check if two date ranges overlap
   * Used to detect role conflicts
   */
  private doRolesOverlap(
    range1: { validFrom: Date; validTo?: Date },
    range2: { validFrom: Date; validTo?: Date },
  ): boolean {
    // Range 1: [validFrom, validTo]
    // Range 2: [validFrom, validTo]
    // Overlap if: range1.validFrom <= range2.validTo AND range2.validFrom <= range1.validTo

    // Handle null validTo (= no end date)
    const r1End = range1.validTo ?? new Date('2100-01-01');
    const r2End = range2.validTo ?? new Date('2100-01-01');

    return range1.validFrom <= r2End && range2.validFrom <= r1End;
  }
}
