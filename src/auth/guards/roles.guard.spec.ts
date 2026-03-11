import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ExecutionContext } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
import { UserRole } from '../../user/user.entity';
import { StaffRole } from '../../staff/staff.entity';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;
  let mockContext: ExecutionContext;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        RolesGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  beforeEach(() => {
    mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: null,
        }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as ExecutionContext;
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow access when no roles are required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(null);
    expect(guard.canActivate(mockContext)).toBe(true);
  });

  it('should deny access when user is not present', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.ADMIN]);
    expect(guard.canActivate(mockContext)).toBe(false);
  });

  describe('Staff Role Hierarchy', () => {
    beforeEach(() => {
      mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              role: StaffRole.ADMIN_LOCAL,
            },
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;
    });

    it('should allow ADMIN_LOCAL access to all staff roles', () => {
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([
          StaffRole.MEDECIN,
          StaffRole.INFIRMIER,
          StaffRole.SECRETAIRE,
        ]);
      expect(guard.canActivate(mockContext)).toBe(true);
    });

    it('should allow MEDECIN access to INFIRMIER and SECRETAIRE roles', () => {
      const mockContextMedecin = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: StaffRole.MEDECIN },
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([StaffRole.INFIRMIER, StaffRole.SECRETAIRE]);
      expect(guard.canActivate(mockContextMedecin)).toBe(true);
    });

    it('should allow INFIRMIER access to SECRETAIRE role only', () => {
      const mockContextInfirmier = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: StaffRole.INFIRMIER },
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([StaffRole.SECRETAIRE]);
      expect(guard.canActivate(mockContextInfirmier)).toBe(true);

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([StaffRole.MEDECIN]);
      expect(guard.canActivate(mockContextInfirmier)).toBe(false);
    });
  });

  describe('User Role Access', () => {
    it('should allow ADMIN user access to all roles', () => {
      const mockContextAdmin = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: UserRole.ADMIN },
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([
          StaffRole.MEDECIN,
          StaffRole.INFIRMIER,
          UserRole.USER,
        ]);
      expect(guard.canActivate(mockContextAdmin)).toBe(true);
    });

    it('should restrict regular USER to their assigned role only', () => {
      const mockContextUser = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: { role: UserRole.USER },
          }),
        }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([UserRole.USER]);
      expect(guard.canActivate(mockContextUser)).toBe(true);

      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue([UserRole.ADMIN]);
      expect(guard.canActivate(mockContextUser)).toBe(false);
    });
  });
});
