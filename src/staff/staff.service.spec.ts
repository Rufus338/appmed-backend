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
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

describe('StaffService', () => {
  let service: StaffService;
  let staffRepo: any;
  let userRepo: any;
  let membershipRepo: any;
  let identityRepo: any;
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
    jest.clearAllMocks();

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
        {
          provide: CloudflareR2Service,
          useValue: {
            uploadFile: jest.fn(),
            deleteFile: jest.fn(),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
    staffRepo = module.get(getRepositoryToken(Staff));
    userRepo = module.get(getRepositoryToken(User));
    membershipRepo = module.get(getRepositoryToken(StaffMembership));
    identityRepo = module.get(getRepositoryToken(Identity));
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

  it("n'exige plus le numéro d'ordre pour inviter un rôle clinique", async () => {
    const createDto = {
      email: 'medecin@test.com',
      roles: [StaffRole.MEDECIN_SIMPLE],
      departmentId: 2,
      structureId: '550e8400-e29b-41d4-a716-446655440000',
    };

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

    mockInvitationService.createInvitation.mockResolvedValue({
      invitationId: 'inv-2',
      requiresPasswordSetup: true,
      message: 'Invitation créée',
    });

    await expect(
      service.createInvitation(
        createDto as any,
        requestingStaff,
        requestingIdentity,
        requestingMembership,
        true,
      ),
    ).resolves.toMatchObject({
      invitationId: 'inv-2',
      requiresPasswordSetup: true,
    });

    expect(mockInvitationService.createInvitation).toHaveBeenLastCalledWith({
      email: 'medecin@test.com',
      structureId: '550e8400-e29b-41d4-a716-446655440000',
      departmentId: 2,
      roles: [StaffRole.MEDECIN_SIMPLE],
      invitedBy: 'identity-1',
    });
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
      getActiveRoles: () => [{ role: StaffRole.ADMIN_HOPITAL }],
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
      getActiveRoles: () => [{ role: StaffRole.ADMIN_HOPITAL }],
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

  describe('removeByIdentifier', () => {
    it('archive explicitement un membership sans toucher à l’identité', async () => {
      const membership = {
        id: '550e8400-e29b-41d4-a716-446655440020',
        identityId: '550e8400-e29b-41d4-a716-446655440021',
        structureId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'ACTIVE',
        endDate: undefined,
        deletedAt: undefined,
        terminate: jest.fn(),
        softDelete: jest.fn(),
        isDeleted: jest.fn().mockReturnValue(false),
      } as any;

      membershipRepo.findOne.mockResolvedValue(membership);
      membershipRepo.save.mockResolvedValue(membership);

      const result = await service.archiveMembership(
        membership.id,
        1,
        membership.structureId,
        {
          id: 'membership-admin',
          identityId: 'identity-admin',
          structureId: membership.structureId,
        } as any,
      );

      expect(membership.terminate).toHaveBeenCalled();
      expect(membership.softDelete).toHaveBeenCalled();
      expect(identityRepo.save).not.toHaveBeenCalled();
      expect(identityRepo.remove).not.toHaveBeenCalled();
      expect((result.data as any).identityPreserved).toBe(true);
    });

    it('archive un membership via membershipId UUID', async () => {
      const membership = {
        id: '550e8400-e29b-41d4-a716-446655440010',
        identityId: '550e8400-e29b-41d4-a716-446655440011',
        structureId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'ACTIVE',
        endDate: undefined,
        deletedAt: undefined,
        terminate: jest.fn(),
        softDelete: jest.fn(),
        isDeleted: jest.fn().mockReturnValue(false),
      } as any;

      membershipRepo.findOne.mockResolvedValue(membership);
      membershipRepo.save.mockResolvedValue(membership);

      const result = await service.removeByIdentifier(
        membership.id,
        1,
        membership.structureId,
        {
          id: 'membership-admin',
          identityId: 'identity-admin',
          structureId: membership.structureId,
        } as any,
      );

      expect(membershipRepo.findOne).toHaveBeenCalled();
      expect(membership.terminate).toHaveBeenCalled();
      expect(membership.softDelete).toHaveBeenCalled();
      expect(membershipRepo.save).toHaveBeenCalledWith(membership);
      expect(identityRepo.save).not.toHaveBeenCalled();
      expect(identityRepo.remove).not.toHaveBeenCalled();
      expect((result.data as any).identityPreserved).toBe(true);
      expect(result.message).toContain('archivé');
    });

    it('archive un membership via identityId UUID', async () => {
      const identityId = '550e8400-e29b-41d4-a716-446655440012';
      const membership = {
        id: '550e8400-e29b-41d4-a716-446655440013',
        identityId,
        structureId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'ACTIVE',
        endDate: undefined,
        deletedAt: undefined,
        terminate: jest.fn(),
        softDelete: jest.fn(),
        isDeleted: jest.fn().mockReturnValue(false),
      } as any;

      membershipRepo.findOne.mockResolvedValue(membership);
      membershipRepo.save.mockResolvedValue(membership);

      const result = await service.removeByIdentifier(
        identityId,
        1,
        membership.structureId,
      );

      expect(membershipRepo.findOne).toHaveBeenCalled();
      expect(membership.terminate).toHaveBeenCalled();
      expect(membership.softDelete).toHaveBeenCalled();
      expect(identityRepo.save).not.toHaveBeenCalled();
      expect(identityRepo.remove).not.toHaveBeenCalled();
      expect((result.data as any).identityId).toBe(identityId);
      expect((result.data as any).identityPreserved).toBe(true);
    });

    it('utilise le flux legacy quand identifiant numérique', async () => {
      const staff = {
        id: 23,
        user: { id: 1 },
        isDeleted: false,
        isActive: true,
        email: 'staff@test.com',
        role: 'MEDECIN',
        nom: 'Staff',
        prenom: 'Test',
      } as any;

      staffRepo.findOne.mockResolvedValue(staff);
      staffRepo.save.mockResolvedValue({
        ...staff,
        isDeleted: true,
        isActive: false,
      });

      const result = await service.removeByIdentifier('23', 1, 'structure-any');

      expect(staffRepo.findOne).toHaveBeenCalled();
      expect(staffRepo.save).toHaveBeenCalled();
      expect(result.message).toContain('archivé');
    });

    it('lance NotFoundException si UUID introuvable dans la structure', async () => {
      membershipRepo.findOne.mockResolvedValue(null);

      await expect(
        service.removeByIdentifier(
          '550e8400-e29b-41d4-a716-446655440099',
          1,
          '550e8400-e29b-41d4-a716-446655440000',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
