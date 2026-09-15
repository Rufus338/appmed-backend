// src/ordonnance/ordonnance.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';
import { OrdonnanceService } from './ordonnance.service';
import { OrdonnanceController } from './ordonnance.controller';
import { Consultation } from '../consultation/consultation.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService
import { SecurityModule } from '../security/security.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PaginationModule } from '../common/pagination/pagination.module'; // ✅ Pagination cursor-based
import { DashboardModule } from '../dashboard/dashboard.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { TreatmentProtocol } from '../protocols/entities/treatment-protocol.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ordonnance,
      Consultation,
      HospitalizationFollowUp,
      Hospitalization,
      Patient,
      User,
      Identity,
      StaffMembership,
      TreatmentProtocol,
    ]),
    AuditModule, // ✅ Audit de l'application d'un protocole
    forwardRef(() => StaffModule), // Injection de StaffGuard (avec JwtService)
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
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
  ],
  controllers: [OrdonnanceController],
  providers: [OrdonnanceService, LegacyCompatibilityService],
  exports: [OrdonnanceService, LegacyCompatibilityService],
})
export class OrdonnanceModule {}
