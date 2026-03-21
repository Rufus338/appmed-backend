import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleBasedGuard, RequiredRoles, RequiredPermissions, MinHierarchyLevel } from './role-based.guard';
import { StaffRole } from '../../staff/entities/membership-role.entity';

describe('RoleBasedGuard', () => {
  let guard: RoleBasedGuard;
  let reflector: Reflector;

  const mockMembership = {
    id: 'membership-123',
    getActiveRoles: jest.fn().mockReturnValue([
      {
        role: StaffRole.MEDECIN_SIMPLE,
        getBasePermissions: jest.fn().mockReturnValue([
          'VIEW_PATIENTS',
          'CREATE_PRESCRIPTIONS',
        ]),
      },
    ]),
    getMaxAuthorizationLevel: jest.fn().mockReturnValue(5),
  };

  const mockExecutionContext = (handler?: any, controllerClass?: any) =>
    ({
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          user: {
            membership: mockMembership,
          },
        }),
      }),
      getHandler: jest.fn().mockReturnValue(handler || (() => {})),
      getClass: jest.fn().mockReturnValue(controllerClass || class {}),
    }) as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoleBasedGuard,
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
            getAllAndOverride: jest.fn().mockReturnValue(false),
          },
        },
      ],
    }).compile();

    guard = module.get<RoleBasedGuard>(RoleBasedGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should throw ForbiddenException if no user context', async () => {
    const context = mockExecutionContext();
    (context.switchToHttp().getRequest as jest.Mock).mockReturnValue({
      user: null,
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should throw ForbiddenException if no membership in context', async () => {
    const context = mockExecutionContext();
    (context.switchToHttp().getRequest as jest.Mock).mockReturnValue({
      user: {},
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  describe('RequiredRoles', () => {
    it('should allow access if user has required role', async () => {
      const handler = () => {};
      RequiredRoles(StaffRole.MEDECIN_SIMPLE)(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([StaffRole.MEDECIN_SIMPLE]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(0); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should allow access if user has one of multiple required roles', async () => {
      const handler = () => {};
      RequiredRoles(StaffRole.MEDECIN_SIMPLE, StaffRole.INFIRMIER_SIMPLE)(
        handler,
      );
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([
          StaffRole.MEDECIN_SIMPLE,
          StaffRole.INFIRMIER_SIMPLE,
        ]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(0); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException if user does not have required role', async () => {
      const handler = () => {};
      RequiredRoles(StaffRole.ADMIN_HOPITAL)(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([StaffRole.ADMIN_HOPITAL]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(0); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow access if no roles required', async () => {
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(0); // minHierarchyLevel
      const context = mockExecutionContext();
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });

  describe('RequiredPermissions', () => {
    it('should allow access if user has all required permissions', async () => {
      const handler = () => {};
      RequiredPermissions('VIEW_PATIENTS', 'CREATE_PRESCRIPTIONS')(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce(['VIEW_PATIENTS', 'CREATE_PRESCRIPTIONS']); // requiredPermissions
      const context = mockExecutionContext(handler);
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException if user missing any permission', async () => {
      const handler = () => {};
      RequiredPermissions('VIEW_PATIENTS', 'DELETE_PATIENTS')(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce(['VIEW_PATIENTS', 'DELETE_PATIENTS']); // requiredPermissions
      const context = mockExecutionContext(handler);
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow access if no permissions required', async () => {
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce([]); // requiredPermissions
      const context = mockExecutionContext();
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });

  describe('MinHierarchyLevel', () => {
    it('should allow access if user has sufficient hierarchy level', async () => {
      const handler = () => {};
      MinHierarchyLevel(3)(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(3); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException if user has insufficient hierarchy level', async () => {
      const handler = () => {};
      MinHierarchyLevel(10)(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(10); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow access if no hierarchy level required', async () => {
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([]) // requiredRoles
        .mockReturnValueOnce([]) // requiredPermissions
        .mockReturnValueOnce(0); // minHierarchyLevel
      const context = mockExecutionContext();
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });

  describe('Combined checks', () => {
    it('should allow access if all checks pass', async () => {
      const handler = () => {};
      RequiredRoles(StaffRole.MEDECIN_SIMPLE)(handler);
      RequiredPermissions('VIEW_PATIENTS')(handler);
      MinHierarchyLevel(3)(handler);
      (reflector.get as jest.Mock)
        .mockReturnValueOnce([StaffRole.MEDECIN_SIMPLE]) // requiredRoles
        .mockReturnValueOnce(['VIEW_PATIENTS']) // requiredPermissions
        .mockReturnValueOnce(3); // minHierarchyLevel
      const context = mockExecutionContext(handler);
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });
});
