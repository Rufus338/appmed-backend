import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Consultation } from './consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Staff } from '../staff/staff.entity';
import { User } from '../user/user.entity';
import { Examen } from '../examens/examens.entity'; // ✅ FIX: Ajouter Examen
import { Ordonnance } from '../ordonnance/ordonnance.entity'; // ✅ FIX: Ajouter Ordonnance
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';

// Services and Controllers
import { ConsultationService } from './consultation.service';
import { ConsultationController } from './consultation.controller';

// External modules
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { PublicIdConverter } from '../common/utils/public-id-converter.helper';
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { QuotaModule } from '../quota/quota.module';
import { ClinicalContextModule } from '../clinical-context/clinical-context.module';
import { ClinicalDiagnosisModule } from '../clinical-diagnosis/clinical-diagnosis.module';
import { ClinicalComplaintModule } from '../clinical-complaint/clinical-complaint.module';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [
    EventEmitterModule,
    TypeOrmModule.forFeature([
      Consultation,
      Patient,
      Staff,
      User,
      Examen, // ✅ FIX: Ajouter Examen pour ExamenRepository
      Ordonnance, // ✅ FIX: Ajouter Ordonnance pour OrdonnanceRepository
      StaffIdentityMapping, // ✅ Pour récupérer legacy staff ID depuis membership
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    forwardRef(() => NotificationModule), // ✅ Notifications temps réel
    DashboardModule, // ✅ Pour invalider le cache du dashboard
    forwardRef(() => ClinicalContextModule),
    ClinicalDiagnosisModule, // ✅ Normalisation diagnostique (feature-flagged)
    ClinicalComplaintModule, // ✅ Plaintes/symptômes/signes (feature-flagged)
    SearchModule, // ✅ Alias GET /consultations/search → moteur de recherche
    QuotaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
    // ConfigModule is initialized globally in AppModule; do not call forRoot() again here
    ConfigModule,
  ],
  controllers: [ConsultationController],
  providers: [ConsultationService, PublicIdConverter],
  exports: [ConsultationService],
})
export class ConsultationModule {}
