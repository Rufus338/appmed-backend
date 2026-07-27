import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';

// Entities
import { NurseAction } from './nurse-action.entity';
import { NurseMedicationAdministration } from './nurse-medication-administration.entity';
import { NurseObservation } from './nurse-observation.entity';
import { Patient } from '../patient/patient.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

// Services
import { NurseActionService } from './nurse-action.service';
import { NurseMedicationAdministrationService } from './nurse-medication-administration.service';
import { NurseObservationService } from './nurse-observation.service';
import { NurseCareSheetService } from './nurse-care-sheet.service';
import { NurseNotificationService } from './nurse-notification.service';
import { NurseReportingService } from './nurse-reporting.service';

// Controllers
import { NurseActionController } from './nurse-action.controller';
import { NurseMedicationAdministrationController } from './nurse-medication-administration.controller';
import { NurseObservationController } from './nurse-observation.controller';
import { NurseCareSheetController } from './nurse-care-sheet.controller';
import { NurseNotificationController } from './nurse-notification.controller';

// Modules
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { PatientModule } from '../patient/patient.module';
import { NotificationModule } from '../notification/notification.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    EventEmitterModule,
    TypeOrmModule.forFeature([
      NurseAction,
      NurseMedicationAdministration,
      NurseObservation,
      Patient,
      Ordonnance,
      Identity,
      StaffMembership,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: { expiresIn: '1h' },
      }),
      inject: [ConfigService],
    }),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    PatientModule,
    forwardRef(() => NotificationModule), // ✅ Notifications temps réel
  ],
  controllers: [
    NurseActionController,
    NurseMedicationAdministrationController,
    NurseObservationController,
    NurseCareSheetController,
    NurseNotificationController,
  ],
  providers: [
    NurseActionService,
    NurseMedicationAdministrationService,
    NurseObservationService,
    NurseCareSheetService,
    NurseNotificationService,
    NurseReportingService,
  ],
  exports: [
    // Services exports for other modules
    NurseActionService,
    NurseMedicationAdministrationService,
    NurseObservationService,
    NurseCareSheetService,
    NurseNotificationService,
    NurseReportingService,

    // TypeORM exports for testing and other modules
    TypeOrmModule,
  ],
})
export class NurseModule {}
