import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { ActeChirurgicalController } from './acte-chirurgical.controller';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { SubscriptionModule } from '../subscription/subscription.module'; // ✅ Vérification limites abonnement
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ActeChirurgical,
      Patient,
      Consultation,
      DossierMedical, // entités nécessaires
      User, // ✅ Pour conversion structureId->userId
      Identity,
      StaffMembership,
    ]),
    JwtModule.register({
      secret:
        process.env.JWT_SECRET ??
        (() => {
          throw new Error('JWT_SECRET is required');
        })(),
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' } as any,
    }),
    forwardRef(() => StaffModule), // Injection de StaffGuard (avec JwtService)
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    PaginationModule, // ✅ Pagination cursor-based
    SubscriptionModule, // ✅ Vérification limites abonnement
  ],
  controllers: [ActeChirurgicalController],
  providers: [ActeChirurgicalService],
  exports: [ActeChirurgicalService],
})
export class ActeChirurgicalModule {}
