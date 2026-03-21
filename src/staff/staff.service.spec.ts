import { Test, TestingModule } from '@nestjs/testing';
import { StaffService } from './staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff } from './staff.entity';
import { User } from '../user/user.entity';
import { JwtService } from '@nestjs/jwt';
import { HashService } from '../security/hash.service';
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { RoleScope, StaffRole } from './entities/membership-role.entity';
import { UserRole } from '../user/user.entity';
import { InvitationService } from './services/invitation.service';
import { StaffMembership } from './entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { MembershipRole } from './entities/membership-role.entity';
import { EmailService } from '../email/email.service';

describe('StaffService', () => {
  let service: StaffService;
  let staffRepo: any;
  let userRepo: any;
  let membershipRepo: any;
  let roleRepo: any;
  let jwtService: JwtService;
  let hashService: HashService;

  const mockStaffRepo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    remove: jest.fn(),
  };

  const mockUserRepo = {
    findOne: jest.fn(),
  };

  const mockInvitationService = {
    createInvitation: jest.fn(),
  };

  const mockJwtService = {
    sign: jest.fn(),
  };

  const mockHashService = {
    hash: jest.fn(),
    compare: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        {
          provide: getRepositoryToken(Staff),
          useValue: mockStaffRepo,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepo,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: InvitationService,
          useValue: mockInvitationService,
        },
        {
          provide: HashService,
          useValue: mockHashService,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(MembershipRole),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            delete: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: EmailService,
          useValue: {
            send: jest.fn().mockResolvedValue({ messageId: 'msg-1' }),
            sendInvitation: jest.fn().mockResolvedValue({ messageId: 'msg-1' }),
            sendStaffInvitationEmail: jest
              .fn()
              .mockResolvedValue({ messageId: 'msg-1' }),
          },
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
    staffRepo = module.get(getRepositoryToken(Staff));
    userRepo = module.get(getRepositoryToken(User));
    membershipRepo = module.get(getRepositoryToken(StaffMembership));
    roleRepo = module.get(getRepositoryToken(MembershipRole));
    jwtService = module.get<JwtService>(JwtService);
    hashService = module.get<HashService>(HashService);
  });

  it('doit créer un staff', async () => {
    const createDto = {
      nom: 'Admin',
      email: 'admin@test.com',
      password: 'password123',
      role: StaffRole.ADMIN_HOPITAL,
      roles: [StaffRole.ADMIN_HOPITAL],
      telephone: '+1234567890',
      positionTitle: 'Administrateur',
      matricule: 'MAT-001',
      departmentId: 1,
      structureId: '550e8400-e29b-41d4-a716-446655440000',
    };

    // Requesting staff as owner (bypasses permission check)
    const requestingStaff = {
      id: 42,
      role: StaffRole.MEDECIN_CHEF_SERVICE,
      user: { id: 1 },
      structureId: '550e8400-e29b-41d4-a716-446655440000',
    } as any;

    const requestingMembership = {
      id: 'membership-1',
      structureId: '550e8400-e29b-41d4-a716-446655440000',
      identityId: 'identity-1',
    } as any;

    const requestingIdentity = {
      id: 'identity-1',
      email: 'admin@test.com',
    } as any;

    // Mock des méthodes
    mockUserRepo.findOne.mockResolvedValue({ id: 1 });
    mockInvitationService.createInvitation.mockResolvedValue({
      invitationId: 'inv-1',
      requiresPasswordSetup: true,
      message: 'Invitation créée',
    });

    const result = await service.createInvitation(
      createDto as any,
      requestingStaff,
      requestingIdentity,
      requestingMembership,
      true, // isOwner = true to bypass permission check
    );

    expect(mockInvitationService.createInvitation).toHaveBeenCalled();
    expect(result).toHaveProperty('invitationId', 'inv-1');
    expect(result).toHaveProperty('requiresPasswordSetup', true);
  });

  it('doit trouver un staff par son userId', async () => {
    const mockStaff = {
      id: 1,
      nom: 'Admin',
      email: 'admin@mail.com',
      role: StaffRole.ADMIN_HOPITAL,
      user: { id: 1 },
    };

    mockStaffRepo.findOne = jest.fn().mockResolvedValue(mockStaff);

    const result = await service.findByUserId(1);
    expect(result).toEqual(mockStaff);
  });

  it('assigne un rôle DEPARTMENT avec le departmentId du membership', async () => {
    membershipRepo.findOne.mockResolvedValue({
      id: 'membership-1',
      identityId: 'identity-1',
      structureId: 'structure-1',
      departmentId: 7,
      roles: [],
    });
    roleRepo.delete.mockResolvedValue({});
    roleRepo.save.mockImplementation(async (role: any) => ({
      id: 'role-1',
      ...role,
    }));

    const requesterMembership = {
      identityId: 'identity-admin',
      structureId: 'structure-1',
    } as any;

    const result = await service.assignRoleToMembership(
      'membership-1',
      {
        membershipId: 'membership-1',
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.DEPARTMENT,
      } as any,
      requesterMembership,
    );

    expect(result.departmentId).toBe(7);
    expect(result.scope).toBe(RoleScope.DEPARTMENT);
  });

  it('rejette un rôle DEPARTMENT sans departmentId disponible', async () => {
    membershipRepo.findOne.mockResolvedValue({
      id: 'membership-1',
      identityId: 'identity-1',
      structureId: 'structure-1',
      departmentId: undefined,
      roles: [],
    });
    roleRepo.delete.mockResolvedValue({});

    const requesterMembership = {
      identityId: 'identity-admin',
      structureId: 'structure-1',
    } as any;

    await expect(
      service.assignRoleToMembership(
        'membership-1',
        {
          membershipId: 'membership-1',
          role: StaffRole.MEDECIN_SIMPLE,
          scope: RoleScope.DEPARTMENT,
        } as any,
        requesterMembership,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
