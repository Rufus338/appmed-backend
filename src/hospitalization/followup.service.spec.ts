import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HospitalizationFollowUpService } from './followup.service';
import { HospitalizationStatus } from './hospitalization.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { QuotaModuleType } from '../quota/quota.types';

describe('HospitalizationFollowUpService.create - RBAC', () => {
  const hospitalizationRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const eventEmitter = {
    emit: jest.fn(),
  } as unknown as EventEmitter2;

  const auditService = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  const gateway = {
    notifyHospitalizationUpdate: jest.fn(),
  };

  const quotaService = {
    checkQuota: jest.fn().mockResolvedValue(undefined),
    executeWithQuota: jest.fn(),
  };

  let service: HospitalizationFollowUpService;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new HospitalizationFollowUpService(
      {} as any,
      hospitalizationRepository as any,
      {} as any,
      eventEmitter,
      auditService as any,
      gateway as any,
      quotaService as any,
      undefined,
    );

    hospitalizationRepository.findOne.mockResolvedValue({
      id: 30,
      status: HospitalizationStatus.IN_TREATMENT,
      department: { id: 1 },
      patient: { id: 700, firstName: 'John', lastName: 'Doe' },
      user: { id: 99 },
    });
  });

  it('autorise la creation pour SUPER_ADMIN meme sans roles medicaux/infirmiers/admin', async () => {
    const savedFollowUp = {
      id: 123,
      dateTime: new Date(),
      alertDoctor: false,
    } as any;

    quotaService.executeWithQuota.mockResolvedValue(savedFollowUp);

    const membership = {
      id: 'membership-super-admin',
      departmentId: null,
      hasMedicalRoles: jest.fn().mockReturnValue(false),
      hasNursingRoles: jest.fn().mockReturnValue(false),
      hasAdminRoles: jest.fn().mockReturnValue(false),
      hasRole: jest
        .fn()
        .mockImplementation((role: StaffRole) => role === StaffRole.SUPER_ADMIN),
    };

    const result = await service.create(
      { hospitalizationId: 30 } as any,
      membership as any,
      99,
    );

    expect(result).toBe(savedFollowUp);
    expect(quotaService.checkQuota).toHaveBeenCalledWith(
      99,
      QuotaModuleType.FOLLOWUPS,
    );
    expect(quotaService.executeWithQuota).toHaveBeenCalled();
    expect(membership.hasRole).toHaveBeenCalledWith(StaffRole.SUPER_ADMIN);
  });

  it('refuse la creation si aucun role autorise', async () => {
    const membership = {
      id: 'membership-no-rights',
      departmentId: null,
      hasMedicalRoles: jest.fn().mockReturnValue(false),
      hasNursingRoles: jest.fn().mockReturnValue(false),
      hasAdminRoles: jest.fn().mockReturnValue(false),
      hasRole: jest.fn().mockReturnValue(false),
    };

    await expect(
      service.create({ hospitalizationId: 30 } as any, membership as any, 99),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(quotaService.executeWithQuota).not.toHaveBeenCalled();
  });
});