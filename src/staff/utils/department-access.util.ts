import { ForbiddenException } from '@nestjs/common';
import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { StaffMembership } from '../entities/staff-membership.entity';

function getActiveRolesSafe(
  membership?: StaffMembership | null,
): MembershipRole[] {
  if (!membership) {
    return [];
  }

  if (typeof membership.getActiveRoles === 'function') {
    return membership.getActiveRoles();
  }

  return Array.isArray(membership.roles) ? membership.roles : [];
}

export function normalizeDepartmentId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    }
  }

  return null;
}

export function hasGlobalDepartmentAccess(
  membership?: StaffMembership | null,
): boolean {
  if (!membership) {
    return true;
  }

  const activeRoles = getActiveRolesSafe(membership);
  const hasGlobalRole = activeRoles.some(
    (role) => role.scope === RoleScope.GLOBAL || role.role === StaffRole.SUPER_ADMIN,
  );

  if (hasGlobalRole) {
    return true;
  }

  const hasScopedDepartmentRole = activeRoles.some((role) => {
    if (
      role.scope !== RoleScope.DEPARTMENT &&
      role.scope !== RoleScope.TEMPORARY &&
      role.scope !== RoleScope.PROJECT
    ) {
      return false;
    }

    return normalizeDepartmentId(role.departmentId) !== null;
  });

  if (hasScopedDepartmentRole) {
    return false;
  }

  return normalizeDepartmentId(membership.departmentId) === null;
}

export function getAccessibleDepartmentIds(
  membership?: StaffMembership | null,
): number[] | null {
  if (!membership) {
    return null;
  }

  if (hasGlobalDepartmentAccess(membership)) {
    return null;
  }

  const departmentIds = new Set<number>();
  const membershipDepartmentId = normalizeDepartmentId(membership.departmentId);

  if (membershipDepartmentId !== null) {
    departmentIds.add(membershipDepartmentId);
  }

  for (const role of getActiveRolesSafe(membership)) {
    if (
      role.scope === RoleScope.DEPARTMENT ||
      role.scope === RoleScope.TEMPORARY ||
      role.scope === RoleScope.PROJECT
    ) {
      const roleDepartmentId = normalizeDepartmentId(role.departmentId);
      if (roleDepartmentId !== null) {
        departmentIds.add(roleDepartmentId);
      }
    }
  }

  return Array.from(departmentIds.values());
}

export function assertDepartmentAccess(
  membership: StaffMembership,
  targetDepartmentId: unknown,
  resourceLabel: string = 'ce département',
): number {
  const normalizedTargetDepartmentId =
    normalizeDepartmentId(targetDepartmentId);

  if (normalizedTargetDepartmentId === null) {
    throw new ForbiddenException('Département invalide ou manquant');
  }

  const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);
  if (
    accessibleDepartmentIds !== null &&
    !accessibleDepartmentIds.includes(normalizedTargetDepartmentId)
  ) {
    throw new ForbiddenException(
      `Accès refusé: vous n'avez pas accès à ${resourceLabel}`,
    );
  }

  return normalizedTargetDepartmentId;
}

export function resolveDepartmentForScopedWrite(
  membership: StaffMembership,
  requestedDepartmentId?: unknown,
): number | undefined {
  const normalizedRequestedDepartmentId = normalizeDepartmentId(
    requestedDepartmentId,
  );
  const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

  if (accessibleDepartmentIds === null) {
    return normalizedRequestedDepartmentId ?? undefined;
  }

  if (normalizedRequestedDepartmentId !== null) {
    if (!accessibleDepartmentIds.includes(normalizedRequestedDepartmentId)) {
      throw new ForbiddenException(
        `Accès refusé: vous n'avez pas accès au département ${normalizedRequestedDepartmentId}`,
      );
    }

    return normalizedRequestedDepartmentId;
  }

  const defaultDepartmentId = normalizeDepartmentId(membership.departmentId);
  if (
    defaultDepartmentId !== null &&
    accessibleDepartmentIds.includes(defaultDepartmentId)
  ) {
    return defaultDepartmentId;
  }

  if (accessibleDepartmentIds.length === 1) {
    return accessibleDepartmentIds[0];
  }

  throw new ForbiddenException(
    'Aucun département autorisé n’a pu être déterminé pour cette opération',
  );
}

export function applyDepartmentScopeToQuery<T extends ObjectLiteral>(
  queryBuilder: SelectQueryBuilder<T>,
  membership: StaffMembership | undefined,
  departmentColumns: string[],
): SelectQueryBuilder<T> {
  const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

  if (accessibleDepartmentIds === null) {
    return queryBuilder;
  }

  if (accessibleDepartmentIds.length === 0) {
    return queryBuilder.andWhere('1 = 0');
  }

  const conditions = departmentColumns.map(
    (departmentColumn) => `${departmentColumn} IN (:...scopedDepartmentIds)`,
  );

  return queryBuilder.andWhere(`(${conditions.join(' OR ')})`, {
    scopedDepartmentIds: accessibleDepartmentIds,
  });
}

export function getDepartmentScopeCacheKey(
  membership?: StaffMembership | null,
): string {
  if (!membership) {
    return 'global';
  }

  const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);
  if (accessibleDepartmentIds === null) {
    return `membership:${membership.id}:global`;
  }

  return `membership:${membership.id}:departments:${
    accessibleDepartmentIds
      .slice()
      .sort((left, right) => left - right)
      .join('-') || 'none'
  }`;
}
