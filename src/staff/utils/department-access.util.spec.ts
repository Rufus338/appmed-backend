import { ForbiddenException } from '@nestjs/common';
import {
  applyDepartmentScopeToQuery,
  assertDepartmentAccess,
  getAccessibleDepartmentIds,
  getDepartmentScopeCacheKey,
  hasGlobalDepartmentAccess,
  normalizeDepartmentId,
  resolveDepartmentForScopedWrite,
} from './department-access.util';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { StaffMembership } from '../entities/staff-membership.entity';

describe('department-access.util', () => {
  const createRole = (
    role: StaffRole,
    scope: RoleScope,
    departmentId?: string | number,
  ): MembershipRole =>
    ({
      role,
      scope,
      departmentId: departmentId as any,
      isCurrentlyActive: jest.fn().mockReturnValue(true),
      getBasePermissions: jest.fn().mockReturnValue([]),
    }) as unknown as MembershipRole;

  const createMembership = (
    overrides: Partial<StaffMembership> = {},
  ): StaffMembership => {
    const roles = overrides.roles ?? [];
    return {
      id: 'membership-1',
      structureId: 'structure-1',
      departmentId: 12,
      roles,
      getActiveRoles: jest.fn().mockReturnValue(roles),
      ...overrides,
    } as unknown as StaffMembership;
  };

  describe('normalizeDepartmentId', () => {
    it('normalizes valid numeric values', () => {
      expect(normalizeDepartmentId(5)).toBe(5);
      expect(normalizeDepartmentId('42')).toBe(42);
      expect(normalizeDepartmentId(' 7 ')).toBe(7);
    });

    it('rejects invalid values', () => {
      expect(normalizeDepartmentId(undefined)).toBeNull();
      expect(normalizeDepartmentId(null)).toBeNull();
      expect(normalizeDepartmentId('abc')).toBeNull();
      expect(normalizeDepartmentId('0')).toBeNull();
      expect(normalizeDepartmentId(-1)).toBeNull();
    });
  });

  describe('access resolution', () => {
    it('treats missing membership as global access', () => {
      expect(hasGlobalDepartmentAccess(undefined)).toBe(true);
      expect(getAccessibleDepartmentIds(undefined)).toBeNull();
    });

    it('treats admin/global roles as global access', () => {
      const membership = createMembership({
        roles: [createRole(StaffRole.ADMIN_HOPITAL, RoleScope.GLOBAL)],
      });

      expect(hasGlobalDepartmentAccess(membership)).toBe(true);
      expect(getAccessibleDepartmentIds(membership)).toBeNull();
    });

    it('aggregates membership and role department ids', () => {
      const membership = createMembership({
        departmentId: 12,
        roles: [
          createRole(StaffRole.MEDECIN_SIMPLE, RoleScope.DEPARTMENT, '12'),
          createRole(StaffRole.INFIRMIER_SIMPLE, RoleScope.TEMPORARY, 18),
          createRole(StaffRole.SECRETAIRE, RoleScope.PROJECT, '21'),
        ],
      });

      expect(getAccessibleDepartmentIds(membership)).toEqual([12, 18, 21]);
    });

    it('grants global access for non-admin roles when their scope is GLOBAL', () => {
      const membership = createMembership({
        departmentId: 12,
        roles: [createRole(StaffRole.MEDECIN_SIMPLE, RoleScope.GLOBAL)],
      });

      expect(hasGlobalDepartmentAccess(membership)).toBe(true);
      expect(getAccessibleDepartmentIds(membership)).toBeNull();
    });
  });

  describe('assertDepartmentAccess', () => {
    it('returns the normalized department when access is allowed', () => {
      const membership = createMembership({ departmentId: 12 });
      expect(assertDepartmentAccess(membership, '12', 'la ressource')).toBe(12);
    });

    it('throws when the target department is outside membership scope', () => {
      const membership = createMembership({ departmentId: 12 });
      expect(() =>
        assertDepartmentAccess(membership, 99, 'la ressource'),
      ).toThrow(ForbiddenException);
    });
  });

  describe('resolveDepartmentForScopedWrite', () => {
    it('keeps explicit allowed department ids', () => {
      const membership = createMembership({ departmentId: 12 });
      expect(resolveDepartmentForScopedWrite(membership, '12')).toBe(12);
    });

    it('falls back to membership department when no department is requested', () => {
      const membership = createMembership({ departmentId: 12 });
      expect(resolveDepartmentForScopedWrite(membership, undefined)).toBe(12);
    });

    it('uses the only accessible department when membership default is absent', () => {
      const membership = createMembership({
        departmentId: undefined,
        roles: [createRole(StaffRole.MEDECIN_SIMPLE, RoleScope.DEPARTMENT, 18)],
      });

      expect(resolveDepartmentForScopedWrite(membership, undefined)).toBe(18);
    });

    it('throws when requested department is not allowed', () => {
      const membership = createMembership({ departmentId: 12 });
      expect(() => resolveDepartmentForScopedWrite(membership, 99)).toThrow(
        ForbiddenException,
      );
    });
  });

  describe('applyDepartmentScopeToQuery', () => {
    it('does nothing for global access', () => {
      const membership = createMembership({
        roles: [createRole(StaffRole.ADMIN_HOPITAL, RoleScope.GLOBAL)],
      });
      const queryBuilder = {
        andWhere: jest.fn().mockReturnThis(),
      };

      const result = applyDepartmentScopeToQuery(
        queryBuilder as any,
        membership,
        ['consultation.departmentId'],
      );

      expect(result).toBe(queryBuilder);
      expect(queryBuilder.andWhere).not.toHaveBeenCalled();
    });

    it('adds an IN clause for scoped memberships', () => {
      const membership = createMembership({
        departmentId: 12,
        roles: [createRole(StaffRole.MEDECIN_SIMPLE, RoleScope.DEPARTMENT, 18)],
      });
      const queryBuilder = {
        andWhere: jest.fn().mockReturnThis(),
      };

      applyDepartmentScopeToQuery(queryBuilder as any, membership, [
        'consultation.departmentId',
        'hospitalization.departmentId',
      ]);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(consultation.departmentId IN (:...scopedDepartmentIds) OR hospitalization.departmentId IN (:...scopedDepartmentIds))',
        { scopedDepartmentIds: [12, 18] },
      );
    });
  });

  describe('getDepartmentScopeCacheKey', () => {
    it('builds a stable scoped cache key', () => {
      const membership = createMembership({
        id: 'membership-42',
        departmentId: 18,
        roles: [createRole(StaffRole.MEDECIN_SIMPLE, RoleScope.DEPARTMENT, 12)],
      });

      expect(getDepartmentScopeCacheKey(membership)).toBe(
        'membership:membership-42:departments:12-18',
      );
    });

    it('returns global key for unrestricted scopes', () => {
      expect(getDepartmentScopeCacheKey(undefined)).toBe('global');
      const membership = createMembership({
        id: 'membership-admin',
        roles: [createRole(StaffRole.ADMIN_HOPITAL, RoleScope.GLOBAL)],
      });

      expect(getDepartmentScopeCacheKey(membership)).toBe(
        'membership:membership-admin:global',
      );
    });
  });
});
