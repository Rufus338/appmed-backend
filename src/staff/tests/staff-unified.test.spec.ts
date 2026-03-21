import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Staff, StaffRole } from '../staff.entity';
import { StaffService } from '../staff.service';
import {
  UnifiedStaffJwtStrategy,
  StaffJwtPayload,
} from '../staff-auth.unified.strategy';
import { UnifiedStaffGuard } from '../guards/staff-unified.guard';
import { HashService } from '../../security/hash.service';
import { User, UserRole } from '../../user/user.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { MembershipRole } from '../entities/membership-role.entity';
import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

describe('Staff Unified System (Unit Tests)', () => {
  let staffService: StaffService;
  let jwtService: JwtService;
  let unifiedStrategy: UnifiedStaffJwtStrategy;
  let unifiedGuard: UnifiedStaffGuard;
  let staffRepository: Repository<Staff>;
  let hashService: HashService;

  const mockUser: User = {
    id: 1,
    username: 'hopital-test',
    email: 'admin@hopital-test.com',
    name: 'Hôpital de Test',
    country: 'FR',
    city: 'Paris',
    legalName: 'Hôpital de Test',
    registrationNumber: 'REG-12345',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '123 Test Street',
    phone: '+1234567890',
    hashedPassword: 'hashed_password',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    passwordHistory: [],
    patients: [],
    consultations: [],
    dossiers: [],
    actesChirurgicaux: [],
    staff: [],
    emailTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    isActive: true,
    isDeleted: false,
    publicId: 'pub-user-001',
    defaultCurrency: 'USD',
    generatePublicId: jest.fn(),
  } as any;

  const mockStaff: Staff = {
    id: 1,
    nom: 'Dr. Test',
    firstName: 'John',
    lastName: 'Test',
    email: 'dr.test@hopital-test.com',
    password: 'hashed_staff_password',
    role: StaffRole.MEDECIN,
    user: mockUser,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Staff;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        UnifiedStaffJwtStrategy,
        UnifiedStaffGuard,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock.jwt.token'),
            decode: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              switch (key) {
                case 'JWT_SECRET':
                  return 'test-secret';
                case 'JWT_EXPIRES_IN':
                  return '1h';
                default:
                  return null;
              }
            }),
          },
        },
        {
          provide: HashService,
          useValue: {
            hash: jest
              .fn()
              .mockImplementation((pwd) => Promise.resolve(`hashed_${pwd}`)),
            compare: jest
              .fn()
              .mockImplementation((pwd, hash) =>
                Promise.resolve(hash === `hashed_${pwd}`),
              ),
          },
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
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
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    staffService = module.get<StaffService>(StaffService);
    jwtService = module.get<JwtService>(JwtService);
    unifiedStrategy = module.get<UnifiedStaffJwtStrategy>(
      UnifiedStaffJwtStrategy,
    );
    unifiedGuard = module.get<UnifiedStaffGuard>(UnifiedStaffGuard);
    staffRepository = module.get<Repository<Staff>>(getRepositoryToken(Staff));
    hashService = module.get<HashService>(HashService);
  });

  describe('UnifiedStaffJwtStrategy', () => {
    it('should be defined', () => {
      expect(unifiedStrategy).toBeDefined();
    });

    it('should validate staff token correctly', async () => {
      const payload: StaffJwtPayload = {
        sub: 1,
        staffRole: StaffRole.MEDECIN,
        structureId: 1,
        type: 'staff',
      };

      jest.spyOn(staffService, 'findById').mockResolvedValue(mockStaff);

      const result = await unifiedStrategy.validate(payload);

      expect(result).toEqual({
        staffId: mockStaff.id,
        staffRole: mockStaff.role,
        structureId: mockStaff.user.id,
        email: mockStaff.email,
        nom: mockStaff.nom,
        structure: {
          id: mockStaff.user.id,
          name: mockStaff.user.name,
          email: mockStaff.user.email,
        },
      });
    });

    it('should reject token without type field', async () => {
      const invalidPayload = {
        sub: 1,
        staffRole: StaffRole.MEDECIN,
        structureId: 1,
      } as any;

      await expect(unifiedStrategy.validate(invalidPayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject token with wrong type', async () => {
      const invalidPayload: StaffJwtPayload = {
        sub: 1,
        staffRole: StaffRole.MEDECIN,
        structureId: 1,
        type: 'user' as any,
      };

      await expect(unifiedStrategy.validate(invalidPayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('Staff Service with new methods', () => {
    it('should find staff by ID', async () => {
      jest.spyOn(staffRepository, 'findOne').mockResolvedValue(mockStaff);

      const result = await staffService.findById(1);

      expect(result).toEqual(mockStaff);
      expect(staffRepository.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: ['user'],
      });
    });
  });

  describe('JWT Payload Structure', () => {
    it('should create consistent payload structure', () => {
      const payload: StaffJwtPayload = {
        sub: mockStaff.id,
        staffRole: mockStaff.role,
        structureId: mockStaff.user.id,
        type: 'staff',
      };

      expect(payload.sub).toBe(mockStaff.id);
      expect(payload.staffRole).toBe(mockStaff.role);
      expect(payload.structureId).toBe(mockStaff.user.id);
      expect(payload.type).toBe('staff');
    });
  });
});
