import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import {
  AccessDecisionService,
  AccessContext,
  AuditLevel,
  DataClassification,
} from '../access-decision.service';
import { Identity } from '../../auth/entities/identity.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import {
  MembershipRole,
  StaffRole,
  RoleScope,
} from '../../staff/entities/membership-role.entity';
import { CareTeam } from '../../staff/entities/care-team.entity';
import { AuditService } from '../../audit/audit.service';

const mockIdentity: Identity = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  fullName: 'Dr. Jean Martin',
  verified: true,
} as Identity;

const mockClientInfo = {
  ipAddress: '192.168.1.100',
  userAgent: 'Mozilla/5.0 Test',
  deviceFingerprint: 'device_123',
  sessionId: 'session_456',
  timestamp: new Date(),
};

const roleLevels: Record<StaffRole, number> = {
  [StaffRole.ADMIN_HOPITAL]: 10,
  [StaffRole.MEDECIN_DIRECTEUR]: 9,
  [StaffRole.MEDECIN_CHEF_SERVICE]: 8,
  [StaffRole.MEDECIN_SUPERVISEUR]: 7,
  [StaffRole.MEDECIN_SIMPLE]: 6,
  [StaffRole.PHARMACIEN]: 5,
  [StaffRole.INFIRMIER_SUPERVISEUR]: 5,
  [StaffRole.INFIRMIER_CHEF]: 5,
  [StaffRole.INFIRMIER_SIMPLE]: 4,
  [StaffRole.SECRETAIRE]: 2,
  [StaffRole.MEDECIN_STAGIAIRE]: 1,
  [StaffRole.INFIRMIER_STAGIAIRE]: 1,
  [StaffRole.LABORANTIN]: 3,
};

const createMembership = (status = MembershipStatus.ACTIVE): StaffMembership => {
  const membership = Object.assign(new StaffMembership(), {
    id: '660e8400-e29b-41d4-a716-446655440001',
    identity: mockIdentity,
    identityId: mockIdentity.id,
    structureId: '770e8400-e29b-41d4-a716-446655440002',
    departmentId: '880e8400-e29b-41d4-a716-446655440003',
    status,
    startDate: new Date(Date.now() - 86400000),
    endDate: undefined,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as StaffMembership;

  membership.roles = [];
  membership.careTeams = [];
  membership.isCurrentlyActive = jest.fn(() => status === MembershipStatus.ACTIVE);
  membership.getActiveRoles = jest.fn(() => membership.roles);
  membership.getMaxAuthorizationLevel = jest.fn(() => 0);
  membership.canAccessDepartment = jest.fn(() => true);
  membership.hasRole = jest.fn(() => false);
  membership.getActiveRoles = jest.fn(() => membership.roles);
  return membership;
};

const createRole = (
  membership: StaffMembership,
  roleType: StaffRole,
  scope: RoleScope = RoleScope.GLOBAL,
): MembershipRole => {
  const now = new Date();
  const role = Object.assign(new MembershipRole(), {
    id: `${roleType}-role-id`,
    membership,
    membershipId: membership.id,
    role: roleType,
    scope,
    departmentId: membership.departmentId,
    validFrom: new Date(now.valueOf() - 3600000),
    validTo: null,
    assignedBy: mockIdentity.id,
    assignedAt: now,
    isRevoked: false,
  }) as MembershipRole;

  role.getBasePermissions = jest.fn(() => ['EXPORT_DATA']);
  role.getHierarchyLevel = jest.fn(() => roleLevels[roleType] ?? 0);
  role.isCurrentlyActive = jest.fn(() => true);

  membership.roles = [role];
  (membership.getActiveRoles as jest.Mock).mockReturnValue(membership.roles);
  (membership.getMaxAuthorizationLevel as jest.Mock).mockReturnValue(
    roleLevels[roleType] ?? 0,
  );
  membership.hasRole = jest.fn(() => true);
  return role;
};

describe('AccessDecisionService', () => {
  let service: AccessDecisionService;
  let auditService: jest.Mocked<AuditService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccessDecisionService,
        {
          provide: getRepositoryToken(Identity),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: getRepositoryToken(CareTeam),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AccessDecisionService);
    auditService = module.get(AuditService) as jest.Mocked<AuditService>;
  });

  describe('decide', () => {
    it('allows access when all checks succeed', async () => {
      const membership = createMembership();
      createRole(membership, StaffRole.ADMIN_HOPITAL);

      jest
        .spyOn(service as any, 'validateTokenBinding')
        .mockResolvedValue({ allowed: true, auditLevel: AuditLevel.NONE });

      const context: AccessContext = {
        identity: mockIdentity,
        membership,
        action: 'EXPORT_DATA',
        resource: 'STATISTICS',
        clientInfo: mockClientInfo,
      };

      const decision = await service.decide(context);

      expect(decision.allowed).toBe(true);
      expect(decision.auditLevel).toBe(AuditLevel.CRITICAL);
      expect(auditService.logAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          identityId: mockIdentity.id,
          membershipId: membership.id,
          success: true,
        }),
      );
    });

    it('denies access when token binding fails', async () => {
      const membership = createMembership();
      createRole(membership, StaffRole.ADMIN_HOPITAL);

      jest
        .spyOn(service as any, 'validateTokenBinding')
        .mockResolvedValue({
          allowed: false,
          reason: 'Device fingerprint missing',
          auditLevel: AuditLevel.CRITICAL,
        });

      const context: AccessContext = {
        identity: mockIdentity,
        membership,
        action: 'EXPORT_DATA',
        resource: 'STATISTICS',
        clientInfo: mockClientInfo,
      };

      const decision = await service.decide(context);

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe('Device fingerprint missing');
      expect(decision.auditLevel).toBe(AuditLevel.CRITICAL);
    });

    it('denies access when membership is inactive', async () => {
      const membership = createMembership(MembershipStatus.SUSPENDED);
      createRole(membership, StaffRole.ADMIN_HOPITAL);

      jest
        .spyOn(service as any, 'validateTokenBinding')
        .mockResolvedValue({ allowed: true, auditLevel: AuditLevel.NONE });

      const context: AccessContext = {
        identity: mockIdentity,
        membership,
        action: 'EXPORT_DATA',
        resource: 'STATISTICS',
        clientInfo: mockClientInfo,
      };

      const decision = await service.decide(context);

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe('Membership inactif');
      expect(decision.auditLevel).toBe(AuditLevel.STANDARD);
    });
  });
});
