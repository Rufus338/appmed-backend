import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantIsolationGuard } from './tenant-isolation.guard';

describe('TenantIsolationGuard', () => {
  let guard: TenantIsolationGuard;
  let reflector: Reflector;

  const mockExecutionContext = (staff?: any, user?: any) =>
    ({
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          staff,
          user,
          path: '/test',
          method: 'GET',
        }),
      }),
      getHandler: jest.fn().mockReturnValue(() => {}),
      getClass: jest.fn().mockReturnValue(class {}),
    }) as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantIsolationGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn().mockReturnValue(false),
          },
        },
      ],
    }).compile();

    guard = module.get<TenantIsolationGuard>(TenantIsolationGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow access if no staff and no user (auth handled elsewhere)', () => {
    const context = mockExecutionContext();
    const result = guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should extract tenantId from staff.user.id', () => {
    const context = mockExecutionContext({
      user: { id: 123 },
    });
    const result = guard.canActivate(context);
    expect(result).toBe(true);
    const request = context.switchToHttp().getRequest();
    expect(request.tenantId).toBe(123);
    expect(request.userId).toBe(123);
  });

  it('should extract tenantId from user.userId', () => {
    const context = mockExecutionContext(null, {
      userId: 456,
    });
    const result = guard.canActivate(context);
    expect(result).toBe(true);
    const request = context.switchToHttp().getRequest();
    expect(request.tenantId).toBe(456);
    expect(request.userId).toBe(456);
  });

  it('should extract tenantId from user.sub', () => {
    const context = mockExecutionContext(null, {
      sub: 789,
    });
    const result = guard.canActivate(context);
    expect(result).toBe(true);
    const request = context.switchToHttp().getRequest();
    expect(request.tenantId).toBe(789);
    expect(request.userId).toBe(789);
  });

  it('should throw ForbiddenException if tenantId cannot be extracted', () => {
    const context = mockExecutionContext(null, {});
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should prioritize staff.user.id over user.userId', () => {
    const context = mockExecutionContext(
      {
        user: { id: 123 },
      },
      {
        userId: 456,
      },
    );
    const result = guard.canActivate(context);
    expect(result).toBe(true);
    const request = context.switchToHttp().getRequest();
    expect(request.tenantId).toBe(123);
  });
});
