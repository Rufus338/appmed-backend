import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentController } from './appointment.controller';
import { AppointmentService } from './appointment.service';
import { Appointment } from './appointment.entity';
import { RecurringSchedule } from './recurring-schedule.entity';
import { ScheduleException } from './schedule-exception.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { WaitingQueue } from '../waiting-queue/waiting-queue.entity';
import { NotificationModule } from '../notification/notification.module';
import { SecurityModule } from '../security/security.module';
import { StaffModule } from '../staff/staff.module';
import { RedisCacheModule } from '../cache/redis-cache.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Appointment,
      RecurringSchedule,
      ScheduleException,
      Patient,
      StaffMembership, // ✅ Utiliser StaffMembership au lieu de Staff
      User, // Nécessaire pour conversion structureId->userId
      Department,
      WaitingQueue,
    ]),
    forwardRef(() => NotificationModule),
    forwardRef(() => SecurityModule), // ✅ Pour SecureAuthGuard
    forwardRef(() => StaffModule), // ✅ Pour MembershipGuard
    RedisCacheModule,
  ],
  controllers: [AppointmentController],
  providers: [AppointmentService],
  exports: [AppointmentService],
})
export class AppointmentModule {}
