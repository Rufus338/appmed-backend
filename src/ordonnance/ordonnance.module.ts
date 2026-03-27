// src/ordonnance/ordonnance.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';
import { OrdonnanceService } from './ordonnance.service';
import { OrdonnanceController } from './ordonnance.controller';
import { Consultation } from '../consultation/consultation.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService
import { SecurityModule } from '../security/security.module';
import { JwtModule } from '@nestjs/jwt';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ordonnance,
      Consultation,
      HospitalizationFollowUp,
      Patient,
      User,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule), // Injection de StaffGuard (avec JwtService)
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    PaginationModule, // ✅ Pagination cursor-based
    DashboardModule, // ✅ Pour invalider le cache du dashboard
    JwtModule.register({
      secret:
        process.env.JWT_SECRET ??
        (() => {
          throw new Error('JWT_SECRET is required');
        })(),
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' } as any,
    }),
  ],
  controllers: [OrdonnanceController],
  providers: [OrdonnanceService, LegacyCompatibilityService],
  exports: [OrdonnanceService, LegacyCompatibilityService],
})
export class OrdonnanceModule {}
