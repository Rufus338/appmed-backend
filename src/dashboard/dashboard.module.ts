// src/dashboard/dashboard.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { StatsService } from './stats.service';
import { StatsController } from './stats.controller';
import { DashboardCacheService } from './dashboard-cache.service';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Examen } from '../examens/examens.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Department } from '../department/department.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CurrencyModule } from '../common/currency/currency.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Consultation,
      Ordonnance,
      Examen,
      Patient,
      ActeChirurgical,
      DossierMedical,
      Hospitalization,
      Department,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule), // Fournit StaffGuard et JwtService
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    CurrencyModule, // ✅ NOUVEAU : Pour conversions multi-devises
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) {
          throw new Error('JWT_SECRET is required');
        }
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
  controllers: [DashboardController, StatsController],
  providers: [
    DashboardService,
    StatsService,
    DashboardCacheService,
    LegacyCompatibilityService,
  ],
  exports: [DashboardCacheService, LegacyCompatibilityService], // ✅ Exporter pour utilisation dans d'autres modules
})
export class DashboardModule {}
