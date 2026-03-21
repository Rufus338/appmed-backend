import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepartmentScopeGuard, RequireDepartmentScope } from './department-scope.guard';
import { Staff } from '../staff.entity';
import { StaffMembership, MembershipStatus } from '../entities/staff-membership.entity';
import { StaffRole, RoleScope } from '../entities/membership-role.entity';

describe('DepartmentScopeGuard', () => {
  let guard: DepartmentScopeGuard;
  let reflector: Reflector;
  let staffRepository: Repository<Staff>;
  let membershipRepository: Repository<StaffMembership>;

  const mockStaff: Partial<Staff> = {
    id: 1,
    role: 'MEDECIN' as any,
    departmentId: 123,
  };

  const mockMembership: Partial<StaffMembership> = {
    id: 'membership-123',
    structureId: 'structure-123',
    departmentId: 123,
    status: MembershipStatus.ACTIVE,
    getActiveRoles: jest.fn().mockReturnValue([
      {
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.DEPARTMENT,
        departmentId: 123,
        getBasePermissions: jest.fn().mockReturnValue([]),
      },
    ]),
  };

  const mockExecutionContext = (
    staff?: any,
    user?: any,
    params?: any,
    query?: any,
    body?: any,
  ) =>
    ({
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          staff,
          user,
          params: params || {},
          query: query || {},
          body: body || {},
        }),
      }),
      getHandler: jest.fn().mockReturnValue(() => {}),
      getClass: jest.fn().mockReturnValue(class MockController {}),
    }) as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentScopeGuard,
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
            getAllAndOverride: jest.fn().mockReturnValue(false),
          },
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<DepartmentScopeGuard>(DepartmentScopeGuard);
    reflector = module.get<Reflector>(Reflector);
    staffRepository = module.get<Repository<Staff>>(getRepositoryToken(Staff));
    membershipRepository = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow access if RequireDepartmentScope is not set', async () => {
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const context = mockExecutionContext();
    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should allow access if RequireDepartmentScope is false', async () => {
    (reflector.get as jest.Mock).mockReturnValue(false);
    const context = mockExecutionContext();
    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should throw ForbiddenException if no staff and no user', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const context = mockExecutionContext();
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should allow access for USER owner', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const context = mockExecutionContext(null, {
      type: 'user',
      role: 'USER',
      sub: 'user-123',
    });
    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should allow access if no departmentId in request', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const context = mockExecutionContext(mockStaff);
    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  describe('Department access checks', () => {
    it('should allow access if staff has matching departmentId', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const context = mockExecutionContext(mockStaff, null, {
        departmentId: '123',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException if staff departmentId does not match', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const context = mockExecutionContext(mockStaff, null, {
        departmentId: '456',
      });
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('should allow access if staff has global role (ADMIN_LOCAL)', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const globalStaff = { ...mockStaff, role: 'ADMIN_LOCAL' as any };
      const context = mockExecutionContext(globalStaff, null, {
        departmentId: '456',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should allow access if staff has no departmentId (global access)', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const globalStaff = { ...mockStaff, departmentId: undefined };
      const context = mockExecutionContext(globalStaff, null, {
        departmentId: '456',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });

  describe('Membership-based access checks', () => {
    it('should allow access if membership has matching departmentId', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(mockMembership);
      const context = mockExecutionContext(null, {
        membershipId: 'membership-123',
      }, null, { departmentId: 123 });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should allow access if membership has hierarchical role (ADMIN_HOPITAL)', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const adminMembership = {
        ...mockMembership,
        getActiveRoles: jest.fn().mockReturnValue([
          {
            role: StaffRole.ADMIN_HOPITAL,
            scope: RoleScope.GLOBAL,
            getBasePermissions: jest.fn().mockReturnValue([]),
          },
        ]),
      };
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(adminMembership);
      const context = mockExecutionContext(null, {
        membershipId: 'membership-123',
      }, null, { departmentId: 456 });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should allow access if role has GLOBAL scope', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const globalMembership = {
        ...mockMembership,
        getActiveRoles: jest.fn().mockReturnValue([
          {
            role: StaffRole.MEDECIN_SIMPLE,
            scope: RoleScope.GLOBAL,
            getBasePermissions: jest.fn().mockReturnValue([]),
          },
        ]),
      };
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(globalMembership);
      const context = mockExecutionContext(null, {
        membershipId: 'membership-123',
      }, null, { departmentId: 456 });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should throw ForbiddenException if membership departmentId does not match', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(mockMembership);
      const context = mockExecutionContext(null, {
        membershipId: 'membership-123',
      }, null, { departmentId: 456 });
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('DepartmentId extraction', () => {
    it('should extract departmentId from params', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const context = mockExecutionContext(mockStaff, null, {
        departmentId: '123',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should extract departmentId from query', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const context = mockExecutionContext(mockStaff, null, null, {
        departmentId: '123',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should extract departmentId from body', async () => {
      (reflector.get as jest.Mock).mockReturnValue(true);
      const context = mockExecutionContext(mockStaff, null, null, null, {
        departmentId: '123',
      });
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });
  });
});
