// 📁 src/schedule/schedule.module.ts
// Module unifié pour la gestion des programmes hospitaliers
// UN SEUL SYSTÈME : PeriodicSchedule (hebdomadaire/mensuel)

import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

// Entités périodiques (UN SEUL SYSTÈME)
import { PeriodicSchedule } from './periodic/entities/periodic-schedule.entity';
import { PeriodicDailyAssignment } from './periodic/entities/periodic-daily-assignment.entity';
import { PeriodicStaffAssignment } from './periodic/entities/periodic-staff-assignment.entity';
import { PeriodicBlocStaffAssignment } from './periodic/entities/periodic-bloc-staff-assignment.entity';
import { ScheduleSlot } from './periodic/entities/schedule-slot.entity';
import { SlotStaffAssignment } from './periodic/entities/slot-staff-assignment.entity';
import { BlocAssignment } from './periodic/entities/bloc-assignment.entity';
import { BlocStaffAssignment } from './periodic/entities/bloc-staff-assignment.entity';
import { RotationPattern } from './periodic/entities/rotation-pattern.entity';
import { SurgicalBlockSchedule } from './entities/surgical-block.entity';
import { ScheduleChangeLog } from './entities/schedule-change-log.entity';
// Enums partagés (depuis schedule-assignment pour ScheduleRole et ShiftType)
import {
  ScheduleRole,
  ShiftType,
  AssignmentStatus,
} from './entities/schedule-assignment.entity';

// Controller unifié
import { ScheduleController } from './controllers/schedule.controller';
import { PeriodicScheduleController } from './periodic/controllers/periodic-schedule.controller';

// Service périodique (LE SEUL SERVICE)
import { PeriodicScheduleService } from './periodic/services/periodic-schedule.service';
import { ScheduleValidationService } from './periodic/services/schedule-validation.service';
import { ScheduleEventListener } from './schedule.events';
import { ScheduleCronService } from './schedule.cron';

// Modules dépendants
import { StaffModule } from '../staff/staff.module';
import { DepartmentModule } from '../department/department.module';
import { PatientModule } from '../patient/patient.module';
import { SecurityModule } from '../security/security.module';
import { SubscriptionModule } from '../subscription/subscription.module';

// Entités externes nécessaires
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Department } from '../department/department.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      // Entités périodiques (UN SEUL SYSTÈME)
      PeriodicSchedule,
      PeriodicDailyAssignment,
      PeriodicStaffAssignment,
      PeriodicBlocStaffAssignment,
      // Entités pour créneaux et blocs
      ScheduleSlot,
      SlotStaffAssignment,
      BlocAssignment,
      BlocStaffAssignment,
      RotationPattern,
      // Entités liées
      SurgicalBlockSchedule,
      ScheduleChangeLog,
      // Entités externes
      StaffMembership,
      Department,
      Patient,
      User,
    ]),
    EventEmitterModule.forRoot(),
    forwardRef(() => StaffModule),
    forwardRef(() => DepartmentModule),
    forwardRef(() => PatientModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService/BreakGlassService utilisés par SecureAuthGuard
    SubscriptionModule,
  ],
  controllers: [ScheduleController, PeriodicScheduleController],
  providers: [
    PeriodicScheduleService,
    ScheduleValidationService,
    ScheduleEventListener,
    ScheduleCronService,
  ],
  exports: [PeriodicScheduleService],
})
export class ScheduleModule {}
