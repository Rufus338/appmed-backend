import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ResearchStudy } from './entities/research-study.entity';
import { ResearchStudyRun } from './entities/research-study-run.entity';
import { ResearchStudyExport } from './entities/research-study-export.entity';
import { ResearchAccessLog } from './entities/research-access-log.entity';
import { PatientResearchConsent } from './entities/patient-research-consent.entity';
import { Patient } from '../patient/patient.entity';
import { ResearchStudyService } from './services/research-study.service';
import { ResearchPseudonymizationService } from './services/research-pseudonymization.service';
import { PatientResearchConsentService } from './services/patient-research-consent.service';
import { ResearchController } from './controllers/research.controller';
import { PatientResearchConsentController } from './controllers/patient-research-consent.controller';
import { AnalyticsModule } from '../analytics/analytics.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ResearchStudy,
      ResearchStudyRun,
      ResearchStudyExport,
      ResearchAccessLog,
      PatientResearchConsent,
      Patient,
    ]),
    AnalyticsModule,
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
    ConfigModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is required');
        return {
          secret,
          signOptions: {
            expiresIn:
              configService.get<string>('JWT_EXPIRATION') ||
              process.env.JWT_EXPIRATION ||
              '3600s',
          },
        } as any;
      },
    }),
  ],
  controllers: [ResearchController, PatientResearchConsentController],
  providers: [
    ResearchStudyService,
    ResearchPseudonymizationService,
    PatientResearchConsentService,
    LegacyCompatibilityService,
  ],
  exports: [
    ResearchStudyService,
    ResearchPseudonymizationService,
    PatientResearchConsentService,
  ],
})
export class ResearchModule {}
