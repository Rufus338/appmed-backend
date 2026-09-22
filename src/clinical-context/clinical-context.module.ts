import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { RedisCacheModule } from '../cache/redis-cache.module';
import { Consultation } from '../consultation/consultation.entity';
import { Department } from '../department/department.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Patient } from '../patient/patient.entity';
import { SecurityModule } from '../security/security.module';
import { Staff } from '../staff/staff.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { StaffModule } from '../staff/staff.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { User } from '../user/user.entity';
import { PatientClinicalContextController } from './controllers/patient-clinical-context.controller';
import { ClinicalContextAdminController } from './controllers/clinical-context-admin.controller';
import { FeatureFlagsController } from './controllers/feature-flags.controller';
import { ClinicalObservation } from './entities/clinical-observation.entity';
import { EncounterContextSnapshot } from './entities/encounter-context-snapshot.entity';
import { PatientClinicalFact } from './entities/patient-clinical-fact.entity';
import { ClinicalContextIntegrityMonitor } from './integrity/clinical-context-integrity.monitor';
import { ClinicalContextCacheRepository } from './repositories/clinical-context-cache.repository';
import { ClinicalAlertService } from './services/clinical-alert.service';
import { FeatureFlagsService } from './services/feature-flags.service';
import { ClinicalContextShadowWriteService } from './services/clinical-context-shadow-write.service';
import { ClinicalObservationService } from './services/clinical-observation.service';
import { ClinicalTerminologyService } from './services/clinical-terminology.service';
import { EncounterContextSnapshotService } from './services/encounter-context-snapshot.service';
import { PatientClinicalContextService } from './services/patient-clinical-context.service';
import { PatientClinicalFactService } from './services/patient-clinical-fact.service';
import { AllergyProjectionService } from './projections/allergy-projection.service';
import { VitalsProjectionService } from './projections/vitals-projection.service';
import { ProblemProjectionService } from './projections/problem-projection.service';
import { AlertProjectionService } from './projections/alert-projection.service';
import { TriageProjectionService } from './projections/triage-projection.service';
import { ClinicalContextReprocessingService } from './services/clinical-context-reprocessing.service';
import { ClinicalContextWebSocketGateway } from './gateways/clinical-context-websocket.gateway';

@Module({
  imports: [
    ConfigModule,
    RedisCacheModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret:
          configService.get('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: { expiresIn: '1h' },
      }),
    }),
    TypeOrmModule.forFeature([
      PatientClinicalFact,
      ClinicalObservation,
      EncounterContextSnapshot,
      Patient,
      User,
      Consultation,
      Hospitalization,
      HospitalizationFollowUp,
      Department,
      Staff,
      StaffMembership,
      StaffIdentityMapping,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
  ],
  controllers: [
    PatientClinicalContextController,
    ClinicalContextAdminController,
    FeatureFlagsController,
  ],
  providers: [
    LegacyCompatibilityService,
    FeatureFlagsService,
    ClinicalContextCacheRepository,
    ClinicalTerminologyService,
    ClinicalAlertService,
    PatientClinicalFactService,
    ClinicalObservationService,
    EncounterContextSnapshotService,
    PatientClinicalContextService,
    ClinicalContextIntegrityMonitor,
    ClinicalContextShadowWriteService,
    AllergyProjectionService,
    VitalsProjectionService,
    ProblemProjectionService,
    AlertProjectionService,
    TriageProjectionService,
    ClinicalContextWebSocketGateway,
    ClinicalContextReprocessingService,
  ],
  exports: [
    PatientClinicalContextService,
    PatientClinicalFactService,
    ClinicalObservationService,
    ClinicalContextShadowWriteService,
    ClinicalContextReprocessingService,
    ClinicalContextWebSocketGateway,
  ],
})
export class ClinicalContextModule {}
