// 📁 src/schedule/periodic/periodic.module.ts
// Module pour les programmes hospitaliers périodiques

import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Entités
import {
  PeriodicSchedule,
  PeriodicDailyAssignment,
  // ⚠️ ANCIENNES ENTITÉS (à supprimer après migration)
  // PeriodicStaffAssignment,
  // PeriodicBlocStaffAssignment,
  // ✅ NOUVELLES ENTITÉS
  ScheduleSlot,
  SlotStaffAssignment,
  BlocAssignment,
  BlocStaffAssignment,
  RotationPattern,
} from './entities';

// Services
import { PeriodicScheduleService } from './services/periodic-schedule.service';
import { ScheduleValidationService } from './services/schedule-validation.service';

// Modules dépendants
import { StaffModule } from '../../staff/staff.module';
import { DepartmentModule } from '../../department/department.module';

// Entités externes nécessaires
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { Department } from '../../department/department.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PeriodicSchedule,
      PeriodicDailyAssignment,
      // ⚠️ ANCIENNES ENTITÉS (à supprimer après migration)
      // PeriodicStaffAssignment,
      // PeriodicBlocStaffAssignment,
      // ✅ NOUVELLES ENTITÉS
      ScheduleSlot,
      SlotStaffAssignment,
      BlocAssignment,
      BlocStaffAssignment,
      RotationPattern, // ✅ NOUVEAU : Modèles de roulement
      StaffMembership,
      Department,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => DepartmentModule),
  ],
  // Controller déplacé dans ScheduleModule (unifié)
  controllers: [],
  providers: [PeriodicScheduleService, ScheduleValidationService],
  exports: [PeriodicScheduleService, ScheduleValidationService],
})
export class PeriodicModule {}

