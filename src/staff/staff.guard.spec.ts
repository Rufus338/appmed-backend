import { StaffGuard } from './staff.guard';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { StaffService } from './staff.service';
import { StaffRole } from './staff.entity';
import { UserRole } from '../user/user.entity';

jest.mock('@nestjs/jwt');

const mockExecutionContext = (token = 'valid.token', role = UserRole.USER) => ({
  switchToHttp: jest.fn().mockReturnThis(),
  getRequest: jest.fn().mockReturnValue({
    headers: { authorization: `Bearer ${token}` },
  }),
  getHandler: jest.fn().mockReturnValue({}),
} as unknown as ExecutionContext);

describe('StaffGuard', () => {
  let staffGuard: StaffGuard;
  let jwtService: jest.Mocked<JwtService>;
  let reflector: Reflector;
  let staffService: jest.Mocked<StaffService>;

  beforeEach(() => {
    jwtService = {
      verifyAsync: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;

    reflector = {
      get: jest.fn(),
    } as unknown as Reflector;

    staffService = {
      findByUserId: jest.fn(),
    } as unknown as jest.Mocked<StaffService>;

    staffGuard = new StaffGuard(jwtService, reflector, staffService);
  });

  it('should throw UnauthorizedException if no authorization header', async () => {
    const context = {
      switchToHttp: jest.fn().mockReturnThis(),
      getRequest: jest.fn().mockReturnValue({
        headers: {},
      }),
    } as unknown as ExecutionContext;

    await expect(staffGuard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if token is invalid', async () => {
    jwtService.verifyAsync = jest.fn().mockRejectedValue(new Error('Invalid token'));
    await expect(staffGuard.canActivate(mockExecutionContext())).rejects.toThrow(UnauthorizedException);
  });

  it('should allow access for admin users without staff role check', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({ 
      sub: 1,
      role: UserRole.ADMIN 
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });

  it('should allow access for staff with required role', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({ 
      sub: 1,
      role: UserRole.USER 
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);
    staffService.findByUserId = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
    });

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });

  it('should throw UnauthorizedException for staff with wrong role', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({ 
      sub: 1,
      role: UserRole.USER 
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.ADMIN_LOCAL]);
    staffService.findByUserId = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
    });

    await expect(staffGuard.canActivate(mockExecutionContext())).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if staff member not found', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({ 
      sub: 1,
      role: UserRole.USER 
    });
    reflector.get = jest.fn().mockReturnValue([StaffRole.MEDECIN]);
    staffService.findByUserId = jest.fn().mockResolvedValue(null);

    await expect(staffGuard.canActivate(mockExecutionContext())).rejects.toThrow(UnauthorizedException);
  });

  it('should allow access for staff without required roles', async () => {
    jwtService.verifyAsync = jest.fn().mockResolvedValue({ 
      sub: 1,
      role: UserRole.USER 
    });
    reflector.get = jest.fn().mockReturnValue(null);
    staffService.findByUserId = jest.fn().mockResolvedValue({
      id: 1,
      role: StaffRole.MEDECIN,
    });

    const result = await staffGuard.canActivate(mockExecutionContext());
    expect(result).toBe(true);
  });
}); 