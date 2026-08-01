import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ExamensController } from './examens.controller';
import { ExamenService } from './examens.service';
import { ExamensIAService } from './examens-ia.service';
import { ExamensIntegrationService } from './examens-integration.service';
import { Examen } from './examens.entity';
import { CatalogueExamen } from './catalogue-examen.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { DossierMedicalModule } from '../dossier-medical/dossier-medical.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConfigModule } from '@nestjs/config';
import { IAModule } from '../ia/ia.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CloudflareR2Module } from '../cloudflare-r2/cloudflare-r2.module';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { Patient } from '../patient/patient.entity';

@Module({
  imports: [
    EventEmitterModule,
    TypeOrmModule.forFeature([
      Examen,
      CatalogueExamen,
      Consultation,
      Hospitalization,
      HospitalizationFollowUp,
      Ordonnance,
      Identity,
      StaffMembership,
      LigneFacture,
      Paiement,
      Patient,
    ]),
    CloudflareR2Module,
    DossierMedicalModule,
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    forwardRef(() => NotificationModule), // ✅ Notifications temps réel
    PaginationModule, // ✅ Pagination cursor-based
    DashboardModule, // ✅ Pour invalider le cache du dashboard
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
    ConfigModule,
    IAModule,
  ],
  controllers: [ExamensController],
  providers: [ExamenService, ExamensIAService, ExamensIntegrationService],
  exports: [ExamenService, ExamensIAService, ExamensIntegrationService],
})
export class ExamensModule {}
