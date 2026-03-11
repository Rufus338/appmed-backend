import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Staff, StaffRole } from '../staff.entity';
import { StaffService } from '../staff.service';
import {
  UnifiedStaffJwtStrategy,
  StaffJwtPayload,
} from '../staff-auth.unified.strategy';
import { HashService } from '../../security/hash.service';
import { User, UserRole } from '../../user/user.entity';
import { UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { StaffMembership } from '../entities/staff-membership.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { MembershipRole } from '../entities/membership-role.entity';

describe('Staff Unified Integration Test', () => {
  let staffService: StaffService;
  let jwtService: JwtService;
  let unifiedStrategy: UnifiedStaffJwtStrategy;
  let mockStaffRepository: any;

  const mockUser = {
    id: 1,
    username: 'hopital-test',
    email: 'admin@hopital-test.com',
    name: 'Hôpital de Test',
    country: 'FR',
    city: 'Paris',
    hashedPassword: 'hashed_password',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
  };

  const mockStaff = {
    id: 1,
    nom: 'Dr. Test',
    email: 'dr.test@hopital-test.com',
    password: 'hashed_staff_password',
    role: StaffRole.MEDECIN,
    user: mockUser,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    mockStaffRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        UnifiedStaffJwtStrategy,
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
                  return 'test-secret-key';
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
          useValue: mockStaffRepository,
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
          provide: AuditService,
          useValue: {
            createAuditLog: jest.fn(),
            getAuditLogs: jest.fn(),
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
      ],
    }).compile();

    staffService = module.get<StaffService>(StaffService);
    jwtService = module.get<JwtService>(JwtService);
    unifiedStrategy = module.get<UnifiedStaffJwtStrategy>(
      UnifiedStaffJwtStrategy,
    );
  });

  describe('Unified JWT Strategy Integration', () => {
    it('should validate a complete staff authentication flow', async () => {
      mockStaffRepository.findOne.mockResolvedValue(mockStaff);

      const payload: StaffJwtPayload = {
        sub: mockStaff.id,
        staffRole: mockStaff.role,
        structureId: mockUser.id,
        type: 'staff',
      };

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

      expect(mockStaffRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockStaff.id },
        relations: ['user'],
      });
    });

    it('should reject invalid token types', async () => {
      const invalidPayload = {
        sub: 1,
        staffRole: StaffRole.MEDECIN,
        structureId: 1,
        type: 'user',
      } as any;

      await expect(unifiedStrategy.validate(invalidPayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should reject tokens for non-existent staff', async () => {
      mockStaffRepository.findOne.mockResolvedValue(null);

      const payload: StaffJwtPayload = {
        sub: 999,
        staffRole: StaffRole.MEDECIN,
        structureId: 1,
        type: 'staff',
      };

      await expect(unifiedStrategy.validate(payload)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('Service Integration with findById', () => {
    it('should find staff by ID with relations', async () => {
      mockStaffRepository.findOne.mockResolvedValue(mockStaff);

      const result = await staffService.findById(1);

      expect(result).toEqual(mockStaff);
      expect(mockStaffRepository.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: ['user'],
      });
    });

    it('should return null for non-existent staff', async () => {
      mockStaffRepository.findOne.mockResolvedValue(null);

      const result = await staffService.findById(999);

      expect(result).toBeNull();
    });
  });

  describe('JWT Payload Consistency', () => {
    it('should maintain consistent structure with auth principal', () => {
      const staffPayload: StaffJwtPayload = {
        sub: 1,
        staffRole: 'MEDECIN',
        structureId: 100,
        type: 'staff',
      };

      const userPayload = {
        sub: 100,
        role: 'USER',
      };

      expect(typeof staffPayload.sub).toBe('number');
      expect(typeof userPayload.sub).toBe('number');
      expect(staffPayload).toHaveProperty('type', 'staff');
      expect(staffPayload.structureId).toBe(userPayload.sub);
    });

    it('should create proper JWT token', () => {
      const payload: StaffJwtPayload = {
        sub: 1,
        staffRole: StaffRole.ADMIN_LOCAL,
        structureId: 100,
        type: 'staff',
      };

      const token = jwtService.sign(payload);

      expect(jwtService.sign).toHaveBeenCalledWith(payload);
      expect(token).toBe('mock.jwt.token');
    });
  });

  describe('Staff Roles Validation', () => {
    it('should validate all staff roles correctly', () => {
      const roles = Object.values(StaffRole);
      expect(roles).toContain('MEDECIN');
      expect(roles).toContain('SECRETAIRE');
      expect(roles).toContain('INFIRMIER');
      expect(roles).toContain('LABO');
      expect(roles).toContain('ADMIN_LOCAL');
      expect(roles.length).toBe(8);
    });

    it('should work with different role types in payload', async () => {
      mockStaffRepository.findOne.mockResolvedValue({
        ...mockStaff,
        role: StaffRole.ADMIN_LOCAL,
      });

      const payload: StaffJwtPayload = {
        sub: 1,
        staffRole: StaffRole.ADMIN_LOCAL,
        structureId: 1,
        type: 'staff',
      };

      const result = await unifiedStrategy.validate(payload);

      expect(result.staffRole).toBe(StaffRole.ADMIN_LOCAL);
    });
  });
});
