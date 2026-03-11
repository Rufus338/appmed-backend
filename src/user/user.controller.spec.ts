import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User, UserRole } from './user.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { TenantIsolationGuard } from '../common/guards/tenant-isolation.guard';
import { RoleBasedGuard } from '../security/guards/role-based.guard';

// Mock services
const mockUserService = () => ({
  getById: jest.fn(),
  create: jest.fn(),
});

describe('UserController', () => {
  let controller: UserController;
  let service: UserService;

  beforeEach(async () => {
    const moduleBuilder = Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useFactory: mockUserService,
        },
        {
          provide: getRepositoryToken(User),
          useValue: {},
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: () => 'any value',
            set: () => jest.fn(),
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
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
            signAsync: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    });

    const secureAuthGuardMock = { canActivate: jest.fn().mockResolvedValue(true) };
    const membershipGuardMock = { canActivate: jest.fn().mockResolvedValue(true) };
    const tenantIsolationGuardMock = { canActivate: jest.fn().mockResolvedValue(true) };
    const roleBasedGuardMock = { canActivate: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await moduleBuilder
      .overrideGuard(SecureAuthGuard)
      .useValue(secureAuthGuardMock)
      .overrideGuard(MembershipGuard)
      .useValue(membershipGuardMock)
      .overrideGuard(TenantIsolationGuard)
      .useValue(tenantIsolationGuardMock)
      .overrideGuard(RoleBasedGuard)
      .useValue(roleBasedGuardMock)
      .compile();

    controller = module.get<UserController>(UserController);
    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should get user profile', async () => {
    const user = {
      id: 1,
      publicId: 'pub-user-001',
      username: 'testuser',
      email: 'test@example.com',
      country: 'Testland',
      city: 'Testville',
      legalName: 'Test Hospital',
      registrationNumber: 'REG-12345',
      structureType: 'HOSPITAL' as any,
      legalForm: 'SARL' as any,
      address: '123 Test Street',
      phone: '+1234567890',
      role: UserRole.USER,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
    };
    jest.spyOn(service, 'getById').mockResolvedValue(user);

    const result = await controller.profile({ userId: 1 });
    expect(result).toEqual(user);
  });

  it('should throw an error if user profile not found', async () => {
    jest
      .spyOn(service, 'getById')
      .mockRejectedValue(new Error('User not found'));

    await expect(controller.profile({ userId: 1 })).rejects.toThrow(
      'User not found',
    );
  });
});
