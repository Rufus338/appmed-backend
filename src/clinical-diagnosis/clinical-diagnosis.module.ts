import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ClinicalDiagnosis } from './clinical-diagnosis.entity';
import { ClinicalDiagnosisService } from './clinical-diagnosis.service';
import { ClinicalDiagnosisBackfillService } from './clinical-diagnosis-backfill.service';
import { ClinicalDiagnosisController } from './clinical-diagnosis.controller';
import { DiagnosisNormalizerService } from './diagnosis-normalizer.service';
import { DiagnosisDictionary } from '../diagnosis/diagnosis-dictionary.entity';
import { DiagnosisModule } from '../diagnosis/diagnosis.module';
import { User } from '../user/user.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Patient } from '../patient/patient.entity';
import { Department } from '../department/department.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ClinicalDiagnosis,
      DiagnosisDictionary,
      User,
      Identity,
      StaffMembership,
      Patient,
      Department,
      Hospitalization,
    ]),
    DiagnosisModule,
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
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
  controllers: [ClinicalDiagnosisController],
  providers: [
    ClinicalDiagnosisService,
    DiagnosisNormalizerService,
    ClinicalDiagnosisBackfillService,
    LegacyCompatibilityService,
  ],
  exports: [ClinicalDiagnosisService, DiagnosisNormalizerService],
})
export class ClinicalDiagnosisModule {}
