import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { QuotaGuard } from './quota.guard';
import { QuotaModuleType } from '../quota.types';

describe('QuotaGuard', () => {
  let guard: QuotaGuard;

  const mockReflector = {
    getAllAndOverride: jest.fn(),
  };

  const mockQuotaService = {
    checkQuota: jest.fn(),
  };

  const createExecutionContext = (request: any) =>
    ({
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockReflector.getAllAndOverride.mockReturnValue(QuotaModuleType.PATIENTS);
    mockQuotaService.checkQuota.mockResolvedValue({ allowed: true });

    guard = new QuotaGuard(
      mockReflector as unknown as Reflector,
      mockQuotaService as any,
    );
  });

  it('should bypass quota checks for owner accounts', async () => {
    const context = createExecutionContext({
      user: { isOwner: true, userId: 20 },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(mockQuotaService.checkQuota).not.toHaveBeenCalled();
  });

  it('should check quota for non-owner authenticated users', async () => {
    const context = createExecutionContext({
      user: { userId: 20 },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(mockQuotaService.checkQuota).toHaveBeenCalledWith(
      20,
      QuotaModuleType.PATIENTS,
    );
  });

  it('should throw UnauthorizedException when no authenticated user id is present', async () => {
    const context = createExecutionContext({ user: {} });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});