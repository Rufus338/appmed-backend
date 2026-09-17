import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Hospitalization } from './hospitalization.entity';
import { HospitalizationFollowUp } from './hospitalization-followup.entity';
import { HospitalizationService } from './hospitalization.service';
import { HospitalizationFollowUpService } from './followup.service';
import { FollowUpIAService } from './followup-ia.service';
import { HospitalizationController } from './hospitalization.controller';
import { HospitalizationFollowUpController } from './followup.controller';
import { ConfigModule } from '@nestjs/config';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Staff } from '../staff/staff.entity';
import { Department } from '../department/department.entity';
import { User } from '../user/user.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { PatientModule } from '../patient/patient.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { ConsultationModule } from '../consultation/consultation.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { HospitalizationGateway } from './hospitalization.gateway';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { SubscriptionModule } from '../subscription/subscription.module'; // ✅ Vérification limites abonnement
import { DeploymentModule } from '../deployment/deployment.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { QuotaModule } from '../quota/quota.module';
import { ClinicalContextModule } from '../clinical-context/clinical-context.module';
import { ClinicalDiagnosisModule } from '../clinical-diagnosis/clinical-diagnosis.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Hospitalization,
      HospitalizationFollowUp,
      Patient,
      Consultation,
      Staff,
      Department,
      User,
      StaffIdentityMapping,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => PatientModule),
    forwardRef(() => ConsultationModule),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    forwardRef(() => NotificationModule), // ✅ Notifications temps réel
    PaginationModule, // ✅ Pagination cursor-based
    SubscriptionModule, // ✅ Vérification limites abonnement
    forwardRef(() => DeploymentModule),
    QuotaModule,
    DashboardModule, // ✅ Pour invalider le cache du dashboard
    forwardRef(() => ClinicalContextModule),
    ClinicalDiagnosisModule, // ✅ Normalisation diagnostique (feature-flagged)
    ConfigModule,
    EventEmitterModule,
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
  controllers: [HospitalizationController, HospitalizationFollowUpController],
  providers: [
    HospitalizationService,
    HospitalizationFollowUpService,
    FollowUpIAService,
    HospitalizationGateway,
  ],
  exports: [
    HospitalizationService,
    HospitalizationFollowUpService,
    FollowUpIAService,
    HospitalizationGateway,
  ],
})
export class HospitalizationModule {}
