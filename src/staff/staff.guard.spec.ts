import { StaffGuard } from './staff.guard';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { StaffService } from './staff.service';
import { StaffRole } from './staff.entity';
import { UserRole } from '../user/user.entity';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

jest.mock('@nestjs/jwt');

const mockExecutionContext = (token = 'valid.token', role = UserRole.USER) =>
  ({
    switchToHttp: jest.fn().mockReturnThis(),
    getRequest: jest.fn().mockReturnValue({
      headers: { authorization: `Bearer ${token}` },
    }),
    getHandler: jest.fn().mockReturnValue({}),
  }) as unknown as ExecutionContext;

describe('StaffGuard', () => {
  let staffGuard: StaffGuard;
  let jwtService: JwtService;
  let reflector: Reflector;
  let staffService: StaffService;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
            sign: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
            get: jest.fn(),
          },
        },
        {
          provide: StaffService,
          useValue: {
            findByEmail: jest.fn(),
            findByUserId: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_SECRET') return 'test-secret-key';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    jwtService = module.get<JwtService>(JwtService);
    reflector = module.get<Reflector>(Reflector);
    staffService = module.get<StaffService>(StaffService);
    configService = module.get<ConfigService>(ConfigService);
    staffGuard = new StaffGuard(
      jwtService,
      reflector,
      configService,
      staffService,
    );
  });

  it('should be defined', () => {
    expect(staffGuard).toBeDefined();
  });

  it('should throw UnauthorizedException if no authorization header', async () => {
    const context = {
      switchToHttp: jest.fn().mockReturnThis(),
      getRequest: jest.fn().mockReturnValue({
        headers: {},
      }),
    } as unknown as ExecutionContext;

    await expect(staffGuard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if token is invalid', async () => {
    jwtService.verifyAsync = jest
      .fn()
      .mockRejectedValue(new Error('Invalid token'));
    await expect(
      staffGuard.canActivate(mockExecutionContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should allow access for admin users without staff role check', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({
      sub: 1,
      userId: 1,
      role: UserRole.ADMIN,
      type: 'user',
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);
    staffService.findByUserId = jest.fn().mockResolvedValue(null); // Pas de staff, crée un staff virtuel

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });

  it('should allow access for staff with required role', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({
      sub: 1,
      userId: 1,
      role: UserRole.USER,
      type: 'user',
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);
    staffService.findByUserId = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
      user: { id: 1 },
    });

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });

  it('should throw UnauthorizedException for staff with wrong role', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({
      sub: 1, // staffId
      userId: 1,
      role: StaffRole.MEDECIN,
      type: 'staff',
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.ADMIN_LOCAL]);
    staffService.findById = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
      user: { id: 1 },
    });

    await expect(
      staffGuard.canActivate(mockExecutionContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if staff member not found', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({
      sub: 1, // staffId
      userId: 1,
      role: StaffRole.MEDECIN,
      type: 'staff',
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);
    staffService.findById = jest.fn().mockResolvedValue(null);

    await expect(
      staffGuard.canActivate(mockExecutionContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should allow access for staff without required roles', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({
      sub: 1,
      userId: 1,
      role: UserRole.USER,
      type: 'user',
    });
    reflector.get = jest.fn().mockReturnValue(null);
    staffService.findByUserId = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
      user: { id: 1 },
    });

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });
});
