import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { ActeChirurgicalController } from './acte-chirurgical.controller';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { CatalogueActe } from './catalogue-acte.entity';
import { CatalogueActeService } from './catalogue-acte.service';
import { CatalogueActeController } from './catalogue-acte.controller';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { SubscriptionModule } from '../subscription/subscription.module'; // ✅ Vérification limites abonnement
import { FacturationModule } from '../facturation/facturation.module'; // ✅ Vérification paiement avant réalisation
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ActeChirurgical,
      CatalogueActe,
      Patient,
      Consultation,
      DossierMedical, // entités nécessaires
      User, // ✅ Pour conversion structureId->userId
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
    forwardRef(() => StaffModule), // Injection de StaffGuard (avec JwtService)
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    PaginationModule, // ✅ Pagination cursor-based
    SubscriptionModule, // ✅ Vérification limites abonnement
    FacturationModule, // ✅ Vérification paiement avant réalisation
    EventEmitterModule, // ✅ Émission des événements de facturation (acte-chirurgical.facturable)
  ],
  controllers: [CatalogueActeController, ActeChirurgicalController],
  providers: [ActeChirurgicalService, CatalogueActeService],
  exports: [ActeChirurgicalService, CatalogueActeService],
})
export class ActeChirurgicalModule {}
