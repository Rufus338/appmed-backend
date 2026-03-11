import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ForbiddenException, BadRequestException, HttpException } from '@nestjs/common';

import { BreakGlassService, BreakGlassLevel, BreakGlassStatus } from '../break-glass.service';
import { StaffMembership, MembershipStatus } from '../../staff/entities/staff-membership.entity';
import { MembershipRole, StaffRole, RoleScope } from '../../staff/entities/membership-role.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { AuditService } from '../../audit/audit.service';
import { ClientInfo } from '../access-decision.service';

const mockIdentity: Identity = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  fullName: 'Dr. Jean Martin',
  verified: true,
} as Identity;

const mockClientInfo: ClientInfo = {
  ipAddress: '192.168.1.100',
  userAgent: 'Mozilla/5.0 Test',
  deviceFingerprint: 'device_123',
  sessionId: 'session_456',
  timestamp: new Date(),
};

const createMembership = (
  role: StaffRole,
  status: MembershipStatus = MembershipStatus.ACTIVE,
): StaffMembership => {
  const membership = Object.assign(new StaffMembership(), {
    id: '660e8400-e29b-41d4-a716-446655440001',
    identity: mockIdentity,
    identityId: mockIdentity.id,
    structureId: '770e8400-e29b-41d4-a716-446655440002',
    departmentId: '880e8400-e29b-41d4-a716-446655440003',
    status,
    startDate: new Date(Date.now() - 86400000),
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as StaffMembership;

  const membershipRole = Object.assign(new MembershipRole(), {
    id: `${role.toLowerCase()}-role-id`,
    membership,
    membershipId: membership.id,
    role,
    scope: RoleScope.GLOBAL,
    validFrom: new Date(Date.now() - 3600000),
    validTo: null,
    assignedBy: mockIdentity.id,
    assignedAt: new Date(),
    isRevoked: false,
  }) as MembershipRole;

  membership.roles = [membershipRole];
  membership.isCurrentlyActive = jest.fn(() => status === MembershipStatus.ACTIVE);
  (membership.getActiveRoles as jest.Mock) = jest.fn(() => membership.roles);
  (membership.getMaxAuthorizationLevel as jest.Mock) = jest.fn(() => role === StaffRole.ADMIN_HOPITAL ? 10 : 5);
  (membership.hasRole as jest.Mock) = jest.fn(() => true);

  return membership;
};

describe('BreakGlassService', () => {
  let service: BreakGlassService;
  let membershipRepository: jest.Mocked<Repository<StaffMembership>>;
  let auditService: jest.Mocked<AuditService>;

  const stubMembership = (membership: StaffMembership) => {
    (membershipRepository.findOne as jest.Mock).mockResolvedValue(membership);
  };

  beforeEach(async () => {
    const mockMembershipRepo = {
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<StaffMembership>>;

    const mockAudit = {
      logAsync: jest.fn(),
      log: jest.fn(),
      logStructureUpdate: jest.fn(),
      logAccessDenied: jest.fn(),
      logEntityCreated: jest.fn(),
      logSecurityEvent: jest.fn(),
      getAuditLogs: jest.fn(),
      getRecentAudits: jest.fn(),
      getLastAuditForAction: jest.fn(),
      getLastLoginInfo: jest.fn(),
    } as unknown as jest.Mocked<AuditService>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BreakGlassService,
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: mockMembershipRepo,
        },
        {
          provide: AuditService,
          useValue: mockAudit,
        },
      ],
    }).compile();

    service = module.get(BreakGlassService);
    membershipRepository = mockMembershipRepo;
    auditService = mockAudit;
  });

  afterEach(() => {
    (service as any).recentActivations.clear();
    (service as any).activeSessions.clear();
    jest.clearAllMocks();
  });

  describe('activateBreakGlass', () => {
    it('activates break-glass for admin role', async () => {
      const membership = createMembership(StaffRole.ADMIN_HOPITAL);
      stubMembership(membership);

      const result = await service.activateBreakGlass({
        membershipId: membership.id,
        level: BreakGlassLevel.EMERGENCY_READ,
        justification:
          'urgence vitale critique, accès incontournable aux antécédents pour sauver la vie',
        clientInfo: mockClientInfo,
      });

      expect(result.session.status).toBe(BreakGlassStatus.ACTIVE);
      expect(result.conditions).toContain('Lecture seule autorisée');
      expect(auditService.logAsync).toHaveBeenCalled();
    });

    it('rejects activation for insufficient role', async () => {
      const membership = createMembership(StaffRole.MEDECIN_SIMPLE);
      stubMembership(membership);

      await expect(
        service.activateBreakGlass({
          membershipId: membership.id,
          level: BreakGlassLevel.EMERGENCY_ADMIN,
          justification:
            'urgence critique en cardiologie, nécessité d\'accès direct aux dossiers',
          clientInfo: mockClientInfo,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('enforces rate limiting after three activations', async () => {
      const membership = createMembership(StaffRole.ADMIN_HOPITAL);
      stubMembership(membership);
      (service as any).recentActivations.set(membership.structureId, [
        new Date(),
        new Date(),
        new Date(),
      ]);

      await expect(
        service.activateBreakGlass({
          membershipId: membership.id,
          level: BreakGlassLevel.EMERGENCY_READ,
          justification:
            'urgence répétée - besoin d\'accès immédiat pour coordination critique',
          clientInfo: mockClientInfo,
        }),
      ).rejects.toThrow(HttpException);
    });

    it('requires justification containing keywords', async () => {
      const membership = createMembership(StaffRole.ADMIN_HOPITAL);
      stubMembership(membership);

      await expect(
        service.activateBreakGlass({
          membershipId: membership.id,
          level: BreakGlassLevel.EMERGENCY_READ,
          justification: 'justification trop vague sans urgence réelle',
          clientInfo: mockClientInfo,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('terminateBreakGlass', () => {
    it('terminates an active session', async () => {
      const membership = createMembership(StaffRole.ADMIN_HOPITAL);
      stubMembership(membership);
      const activationResult = await service.activateBreakGlass({
        membershipId: membership.id,
        level: BreakGlassLevel.EMERGENCY_READ,
        justification:
          'urgence vitale critique, accès incontournable aux antécédents pour sauver la vie',
        clientInfo: mockClientInfo,
      });

      await service.terminateBreakGlass(
        activationResult.session.id,
        membership.id,
        'urgence résolue',
      );

      expect(auditService.logAsync).toHaveBeenCalled();
    });

    it('throws when terminating unknown session', async () => {
      await expect(
        service.terminateBreakGlass('unknown_session', mockIdentity.id, 'raison quelconque'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
