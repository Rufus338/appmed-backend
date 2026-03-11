import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { StaffGuard } from '../../src/staff/staff.guard';
import { UserService } from '../../src/user/user.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { StaffService } from '../../src/staff/staff.service';
import { Reflector } from '@nestjs/core';

describe('CRITIQUE #8: Token Revocation', () => {
  let guard: StaffGuard;
  let userService: UserService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffGuard,
        {
          provide: UserService,
          useValue: {
            isTokenRevoked: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('valid-secret'),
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
      ],
    }).compile();

    guard = module.get<StaffGuard>(StaffGuard);
    userService = module.get<UserService>(UserService);
    jwtService = module.get<JwtService>(JwtService);
  });

  it('should reject revoked token', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization: 'Bearer revoked-token',
          },
        }),
      }),
    } as any;

    (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
      sub: 1,
      jti: 'revoked-jti',
      userId: 1,
      role: 'MEDECIN',
    });

    (userService.isTokenRevoked as jest.Mock).mockResolvedValue(true);

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(userService.isTokenRevoked).toHaveBeenCalledWith(1, 'revoked-jti');
  });

  it('should accept non-revoked token', async () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization: 'Bearer valid-token',
          },
        }),
      }),
    } as any;

    (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
      sub: 1,
      jti: 'valid-jti',
      userId: 1,
      role: 'MEDECIN',
    });

    (userService.isTokenRevoked as jest.Mock).mockResolvedValue(false);

    const staffService = guard['staffService'];
    (staffService.findById as jest.Mock).mockResolvedValue({
      id: 1,
      user: { id: 1 },
      role: 'MEDECIN',
    });

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(userService.isTokenRevoked).toHaveBeenCalledWith(1, 'valid-jti');
  });
});

