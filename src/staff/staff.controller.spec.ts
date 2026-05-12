import { Test, TestingModule } from '@nestjs/testing';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff, StaffRole } from './staff.entity';
import { StaffMembership } from './entities/staff-membership.entity';
import { StaffIdentityMapping } from './entities/staff-identity-mapping.entity';
import { Identity } from '../auth/entities/identity.entity';
import { User } from '../user/user.entity';
import { UserRole } from '../user/user.entity';
import { StaffGuard } from './staff.guard';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { InvitationService } from './services/invitation.service';
import { PendingInvitationService } from './services/pending-invitation.service';
import { MembershipRoleService } from './services/membership-role.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { LegacyCompatibilityService } from './services/legacy-compatibility.service';

// Mock services
const mockStaffService = () => ({
  findAllByUser: jest.fn(),
  findAll: jest.fn(),
  create: jest.fn(),
});

describe('StaffController', () => {
  let controller: StaffController;
  let service: StaffService;
  let pendingInvitationService: {
    initiateVerification: jest.Mock;
    verifyAndConsent: jest.Mock;
    acceptAndCreateIdentity: jest.Mock;
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [StaffController],
      providers: [
        {
          provide: StaffService,
          useFactory: mockStaffService,
        },
        {
          provide: InvitationService,
          useValue: {
            createInvitation: jest.fn(),
            acceptInvitation: jest.fn(),
            getStructureInvitations: jest.fn(),
            cancelInvitation: jest.fn(),
            resumeInvitation: jest.fn(),
          },
        },
        {
          provide: PendingInvitationService,
          useValue: {
            initiateVerification: jest.fn(),
            verifyAndConsent: jest.fn(),
            acceptAndCreateIdentity: jest.fn(),
          },
        },
        {
          provide: MembershipRoleService,
          useValue: {
            assignRole: jest.fn(),
            revokeRole: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffIdentityMapping),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: AccessDecisionService,
          useValue: {
            decide: jest.fn().mockResolvedValue({ allowed: true }),
          },
        },
        {
          provide: BreakGlassService,
          useValue: {
            isBreakGlassActive: jest.fn().mockReturnValue(false),
            getActiveSessions: jest.fn().mockReturnValue([]),
          },
        },
        StaffGuard,
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
            verifyAsync: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_SECRET') return 'test-secret';
              return undefined;
            }),
          },
        },
        Reflector,
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: () => 'any value',
            set: () => jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
            getLegacyStaffIdFromMembership: jest.fn().mockResolvedValue(1),
            convertMembershipToLegacyStaff: jest.fn(),
            resolveUserStructure: jest
              .fn()
              .mockResolvedValue({ user: { id: 1 }, userId: 1 }),
            resolveBatchMemberships: jest.fn(),
            isMigrated: jest.fn(),
            getMigrationStats: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<StaffController>(StaffController);
    service = module.get<StaffService>(StaffService);
    pendingInvitationService = module.get(PendingInvitationService);

    const userRepo = module.get(getRepositoryToken(User));
    jest.spyOn(userRepo, 'findOne').mockResolvedValue({
      id: 1,
      publicId: 'test-structure-id',
    });
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find all staff members for a user', async () => {
    const staffList = [
      {
        id: 1,
        publicId: 'pub-001',
        nom: 'John Doe',
        email: 'johndoe@example.com',
        role: StaffRole.MEDECIN,
        telephone: '+1234567890',
        positionTitle: 'Médecin',
        matricule: 'MAT-001',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    jest.spyOn(service, 'findAll').mockResolvedValue({
      message: 'Staff members retrieved successfully',
      total: staffList.length,
      data: staffList,
    });

    const staff: StaffMembership = {
      id: 'test-membership-id',
      identityId: 'test-identity-id',
      structureId: 'test-structure-id',
      status: 'active',
      roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      getActiveRoles: () => [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      isCurrentlyActive: () => true,
    } as any;

    const result = await controller.findAll(staff, {});
    expect(result.data).toEqual(staffList);
  });

  it('should throw an error if no staff members found', async () => {
    const staff: StaffMembership = {
      id: 'test-membership-id',
      identityId: 'test-identity-id',
      structureId: 'test-structure-id',
      status: 'active',
      roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      getActiveRoles: () => [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      isCurrentlyActive: () => true,
    } as any;
    jest
      .spyOn(service, 'findAll')
      .mockRejectedValue(new Error('No staff members found'));

    await expect(controller.findAll(staff, {})).rejects.toThrow(
      'No staff members found',
    );
  });

  it('should initiate verification without admin-entered identity fields', async () => {
    pendingInvitationService.initiateVerification.mockResolvedValue({
      invitationId: 'inv-verify-1',
      verificationToken: 'token-verify-1',
      message: 'Invitation sent',
    });

    const membership: StaffMembership = {
      id: 'membership-1',
      identityId: 'identity-1',
      structureId: 'test-structure-id',
      status: 'active',
      roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      getActiveRoles: () => [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
      isCurrentlyActive: () => true,
    } as any;

    const result = await controller.verifyInvitation(
      {
        email: 'new.staff@example.com',
        roles: ['MEDECIN_SIMPLE'] as any,
        departmentId: 7,
      },
      membership,
      { user: { sub: 'identity-1' } },
    );

    expect(pendingInvitationService.initiateVerification).toHaveBeenCalledWith({
      email: 'new.staff@example.com',
      roles: ['MEDECIN_SIMPLE'],
      structureId: 'test-structure-id',
      departmentId: 7,
      invitedBy: 'membership-1',
    });
    expect(result).toEqual({
      data: {
        verificationToken: 'token-verify-1',
        message: 'Invitation sent',
        expiresIn: 86400,
      },
    });
  });
});
