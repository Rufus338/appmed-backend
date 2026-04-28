// 📁 src/schedule/periodic/services/periodic-schedule.service.spec.ts
// Tests unitaires pour PeriodicScheduleService

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PeriodicScheduleService } from './periodic-schedule.service';
import { PeriodicSchedule } from '../entities/periodic-schedule.entity';
import { PeriodicDailyAssignment } from '../entities/periodic-daily-assignment.entity';
import { ScheduleSlot } from '../entities/schedule-slot.entity';
import { SlotStaffAssignment } from '../entities/slot-staff-assignment.entity';
import { BlocAssignment } from '../entities/bloc-assignment.entity';
import { BlocStaffAssignment } from '../entities/bloc-staff-assignment.entity';
import { RotationPattern } from '../entities/rotation-pattern.entity';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { StaffRole } from '../../../staff/entities/membership-role.entity';
import { Department } from '../../../department/department.entity';
import {
  ScheduleType,
  ScheduleStatus,
} from '../../entities/schedule-enums.entity';
import { PeriodicScheduleType } from '../enums/periodic-schedule-type.enum';
import { ScheduleValidationService } from './schedule-validation.service';
import { SubscriptionLimitsService } from '../../../subscription/subscription-limits.service';

describe('PeriodicScheduleService', () => {
  let service: PeriodicScheduleService;
  let periodicScheduleRepository: Repository<PeriodicSchedule>;
  let membershipRepository: Repository<StaffMembership>;

  const mockPeriodicScheduleRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    remove: jest.fn(),
  };

  const mockMembershipRepository = {
    findOne: jest.fn(),
  };

  const mockValidationService = {
    validateStaffBelongsToUser: jest.fn(),
    validateDailyAssignments: jest.fn(),
  };

  const mockSubscriptionLimitsService = {
    requireScheduleAccess: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PeriodicScheduleService,
        {
          provide: getRepositoryToken(PeriodicSchedule),
          useValue: mockPeriodicScheduleRepository,
        },
        {
          provide: getRepositoryToken(PeriodicDailyAssignment),
          useValue: {},
        },
        {
          provide: getRepositoryToken(ScheduleSlot),
          useValue: {},
        },
        {
          provide: getRepositoryToken(SlotStaffAssignment),
          useValue: {},
        },
        {
          provide: getRepositoryToken(BlocAssignment),
          useValue: {},
        },
        {
          provide: getRepositoryToken(BlocStaffAssignment),
          useValue: {},
        },
        {
          provide: getRepositoryToken(RotationPattern),
          useValue: {},
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: mockMembershipRepository,
        },
        {
          provide: getRepositoryToken(Department),
          useValue: {
            findOne: jest
              .fn()
              .mockResolvedValue({ id: 1, name: 'Test Department' }),
          },
        },
        {
          provide: ScheduleValidationService,
          useValue: mockValidationService,
        },
        {
          provide: SubscriptionLimitsService,
          useValue: mockSubscriptionLimitsService,
        },
      ],
    }).compile();

    service = module.get<PeriodicScheduleService>(PeriodicScheduleService);
    periodicScheduleRepository = module.get<Repository<PeriodicSchedule>>(
      getRepositoryToken(PeriodicSchedule),
    );
    membershipRepository = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should block schedule creation when subscription does not include planning access', async () => {
      const membership = {
        id: 'm1',
        structureId: 's1',
        roles: [{ role: StaffRole.ADMIN_HOPITAL } as any],
      } as StaffMembership;
      const dto = {
        periodType: PeriodicScheduleType.WEEKLY,
        startDate: '2024-01-01',
        endDate: '2024-01-07',
        type: ScheduleType.PERMANENCE,
        departmentId: 1,
      };

      mockSubscriptionLimitsService.requireScheduleAccess.mockRejectedValueOnce(
        new ForbiddenException('Planning indisponible pour ce plan'),
      );

      await expect(service.create(dto as any, 1, membership)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPeriodicScheduleRepository.create).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if membership is not ADMIN_HOPITAL', async () => {
      const membership = {
        id: 'm1',
        structureId: 's1',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE } as any],
      } as StaffMembership;
      const dto = {
        periodType: PeriodicScheduleType.WEEKLY,
        startDate: '2024-01-01',
        endDate: '2024-01-07',
        type: ScheduleType.PERMANENCE,
        departmentId: 1,
      };

      await expect(service.create(dto as any, 1, membership)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should create schedule if membership is ADMIN_HOPITAL', async () => {
      const membership = {
        id: 'm1',
        structureId: 's1',
        roles: [{ role: StaffRole.ADMIN_HOPITAL } as any],
      } as StaffMembership;
      const dto = {
        periodType: PeriodicScheduleType.WEEKLY,
        startDate: '2024-01-01',
        endDate: '2024-01-07',
        type: ScheduleType.PERMANENCE,
        departmentId: 1,
      };

      const createdSchedule = {
        id: 1,
        publicId: 'pub-sched-001',
        ...dto,
        status: ScheduleStatus.DRAFT,
        createdByMembership: membership,
        createdByMembershipId: membership.id,
        user: { id: 1 },
        userId: 1,
        department: { id: 1 } as any,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any;

      mockPeriodicScheduleRepository.create.mockReturnValue(createdSchedule);
      mockPeriodicScheduleRepository.save.mockResolvedValue(createdSchedule);

      const result = await service.create(dto as any, 1, membership);

      expect(result).toEqual(createdSchedule);
      expect(mockPeriodicScheduleRepository.save).toHaveBeenCalled();
    });
  });

  describe('confirm', () => {
    it('should throw NotFoundException if schedule not found', async () => {
      const membership = {
        id: 'm1',
        structureId: 's1',
        roles: [{ role: StaffRole.ADMIN_HOPITAL } as any],
      } as StaffMembership;
      mockPeriodicScheduleRepository.findOne.mockResolvedValue(null);

      await expect(service.confirm(1, 1, membership)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should confirm schedule if found and in DRAFT status', async () => {
      const membership = {
        id: 'm1',
        structureId: 's1',
        roles: [{ role: StaffRole.ADMIN_HOPITAL } as any],
      } as StaffMembership;
      const schedule = {
        id: 1,
        status: ScheduleStatus.DRAFT,
        userId: 1,
        createdByMembershipId: membership.id,
        canBeConfirmed: jest.fn().mockReturnValue(true),
        periodType: PeriodicScheduleType.WEEKLY,
        startDate: '2024-01-01',
        publicId: 'schedule-1',
        user: { id: 1 },
      } as unknown as PeriodicSchedule;

      mockPeriodicScheduleRepository.findOne.mockResolvedValue(schedule);
      mockPeriodicScheduleRepository.save.mockResolvedValue({
        ...schedule,
        status: ScheduleStatus.CONFIRMED,
      });

      const result = await service.confirm(1, 1, membership);

      expect(result.status).toBe(ScheduleStatus.CONFIRMED);
      expect(schedule.canBeConfirmed).toHaveBeenCalled();
    });
  });
});
