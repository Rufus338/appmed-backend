import { Test, TestingModule } from '@nestjs/testing';
import { StaffService } from './staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff } from './staff.entity';
import { User } from '../user/user.entity';
import { JwtService } from '@nestjs/jwt';
import { HashService } from '../security/hash.service';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { StaffRole } from './staff.entity';
import { UserRole } from '../user/user.entity';
import { InvitationService } from './services/invitation.service';
import { StaffMembership } from './entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { MembershipRole } from './entities/membership-role.entity';

describe('StaffService', () => {
  let service: StaffService;
  let staffRepo: any;
  let userRepo: any;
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
            remove: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
    staffRepo = module.get(getRepositoryToken(Staff));
    userRepo = module.get(getRepositoryToken(User));
    jwtService = module.get<JwtService>(JwtService);
    hashService = module.get<HashService>(HashService);
  });

  it('doit créer un staff', async () => {
    const createDto = {
      nom: 'Admin',
      email: 'admin@test.com',
      password: 'password123',
      role: StaffRole.ADMIN_LOCAL,
      telephone: '+1234567890',
      positionTitle: 'Administrateur',
      matricule: 'MAT-001',
      departmentId: 1,
    };

    const requestingStaff = {
      id: 42,
      role: StaffRole.ADMIN_LOCAL,
      user: { id: 1 },
    } as any;

    // Mock des méthodes
    mockUserRepo.findOne.mockResolvedValue({ id: 1 });
    mockInvitationService.createInvitation.mockResolvedValue({
      invitationId: 'inv-1',
      requiresPasswordSetup: true,
      message: 'Invitation créée',
    });

    const result = await service.createInvitation(createDto as any, requestingStaff);

    expect(mockInvitationService.createInvitation).toHaveBeenCalled();
    expect(result).toHaveProperty('invitationId', 'inv-1');
    expect(result).toHaveProperty('requiresPasswordSetup', true);
  });

  it('doit trouver un staff par son userId', async () => {
    const mockStaff = {
      id: 1,
      nom: 'Admin',
      email: 'admin@mail.com',
      role: StaffRole.ADMIN_LOCAL,
      user: { id: 1 },
    };

    mockStaffRepo.findOne = jest.fn().mockResolvedValue(mockStaff);

    const result = await service.findByUserId(1);
    expect(result).toEqual(mockStaff);
  });
});
