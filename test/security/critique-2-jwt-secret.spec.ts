import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { StaffGuard } from '../../src/staff/staff.guard';
import { JwtService } from '@nestjs/jwt';
import { StaffService } from '../../src/staff/staff.service';
import { Reflector } from '@nestjs/core';

describe('CRITIQUE #2: JWT_SECRET Fallback', () => {
  let guard: StaffGuard;
  let configService: ConfigService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffGuard,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
          },
        },
        {
          provide: StaffService,
          useValue: {
            findById: jest.fn(),
            findByUserId: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: 'UserService',
          useValue: {},
        },
      ],
    }).compile();

    guard = module.get<StaffGuard>(StaffGuard);
    configService = module.get<ConfigService>(ConfigService);
    jwtService = module.get<JwtService>(JwtService);
  });

  it('should reject token when JWT_SECRET is undefined', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization: 'Bearer fake-token',
          },
        }),
      }),
    } as any;

    (configService.get as jest.Mock).mockReturnValue(undefined);

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(configService.get).toHaveBeenCalledWith('JWT_SECRET');
  });

  it('should reject token when JWT_SECRET is empty string', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization: 'Bearer fake-token',
          },
        }),
      }),
    } as any;

    (configService.get as jest.Mock).mockReturnValue('');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should accept valid JWT_SECRET', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization: 'Bearer valid-token',
          },
        }),
      }),
    } as any;

    (configService.get as jest.Mock).mockReturnValue('valid-secret-min-32-chars-long');
    (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
      sub: 1,
      userId: 1,
      role: 'MEDECIN',
    });

    const staffService = guard['staffService'];
    jest.spyOn(staffService, 'findById').mockResolvedValue({
      id: 1,
      user: { id: 1 },
      role: 'MEDECIN',
    } as any);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});

