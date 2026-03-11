// 📁 src/schedule/periodic/services/schedule-validation.service.spec.ts
// Tests unitaires pour ScheduleValidationService

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ScheduleValidationService } from './schedule-validation.service';
import { PeriodicDailyAssignment } from '../entities/periodic-daily-assignment.entity';
import { ScheduleSlot } from '../entities/schedule-slot.entity';
import { BlocAssignment } from '../entities/bloc-assignment.entity';
import { ScheduleSlotCode } from '../entities/schedule-slot.entity';
import { BlocNumber } from '../entities/bloc-assignment.entity';
import { ScheduleType } from '../../entities/schedule-enums.entity';
import { AddSlotDto } from '../dto/add-slot.dto';
import { AddBlocDto } from '../dto/add-bloc.dto';

describe('ScheduleValidationService', () => {
  let service: ScheduleValidationService;
  let dailyAssignmentRepository: Repository<PeriodicDailyAssignment>;

  const mockDailyAssignmentRepository = {
    findOne: jest.fn(),
  };
  const mockScheduleSlotRepository = {};
  const mockBlocAssignmentRepository = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleValidationService,
        {
          provide: getRepositoryToken(PeriodicDailyAssignment),
          useValue: mockDailyAssignmentRepository,
        },
        {
          provide: getRepositoryToken(ScheduleSlot),
          useValue: mockScheduleSlotRepository,
        },
        {
          provide: getRepositoryToken(BlocAssignment),
          useValue: mockBlocAssignmentRepository,
        },
      ],
    }).compile();

    service = module.get<ScheduleValidationService>(ScheduleValidationService);
    dailyAssignmentRepository = module.get<Repository<PeriodicDailyAssignment>>(
      getRepositoryToken(PeriodicDailyAssignment),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Note: validateStaffBelongsToUser et validateDailyAssignments n'existent plus dans le service
  // Ces tests sont commentés car les méthodes ont été refactorées
  describe.skip('validateStaffBelongsToUser', () => {
    it('should return staff if found and belongs to user', async () => {
      // legacy test supprimé (staff entity retirée du service)

      // Méthode n'existe plus
      // const result = await service.validateStaffBelongsToUser(1, 1);
      // expect(result).toEqual(staff);
    });
  });

  describe.skip('validateDailyAssignments', () => {
    const userId = 1;
    const currentScheduleId = 1;
    const date = new Date('2024-01-15');

    beforeEach(() => {
      // legacy setup supprimé (staff entity retirée du service)
    });

    it.skip('should pass validation for valid slots', async () => {
      // Méthode validateDailyAssignments n'existe plus
    });

    it.skip('should throw ConflictException for AB + A/B/C conflict', async () => {
      // Méthode validateDailyAssignments n'existe plus
    });

    it.skip('should throw ConflictException for C + A/B conflict', async () => {
      // Méthode validateDailyAssignments n'existe plus
    });

    it.skip('should throw ConflictException for multiple blocs for same staff', async () => {
      // Méthode validateDailyAssignments n'existe plus
    });

    it.skip('should throw ConflictException for slot + bloc conflict', async () => {
      // Méthode validateDailyAssignments n'existe plus
    });
  });
});

