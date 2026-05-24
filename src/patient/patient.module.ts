// src/patient/patient.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientController } from './patient.controller';
import { PatientService } from './patient.service';
import { Patient } from './patient.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { User } from '../user/user.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuditModule } from '../audit/audit.module';
import { PaginationModule } from '../common/pagination/pagination.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { QuotaModule } from '../quota/quota.module';
import { ClinicalContextModule } from '../clinical-context/clinical-context.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Patient,
      User,
      Consultation,
      Examen,
      Ordonnance,
      ActeChirurgical,
      DossierMedical,
      StaffIdentityMapping,
      Identity,
      StaffMembership,
    ]),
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
    forwardRef(() => StaffModule),
    forwardRef(() => ClinicalContextModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    PaginationModule, // ✅ 4.4: Pagination cursor-based
    DashboardModule, // ✅ Pour invalider le cache du dashboard
    QuotaModule,
  ],
  controllers: [
    PatientController, // ✅ Controller fusionné uniquement
  ],
  providers: [PatientService], // ✅ Service fusionné uniquement
  exports: [PatientService],
})
export class PatientModule {}
