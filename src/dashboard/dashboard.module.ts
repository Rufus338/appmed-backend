// src/dashboard/dashboard.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { StatsService } from './stats.service';
import { StatsController } from './stats.controller';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Examen } from '../examens/examens.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Staff } from '../staff/staff.entity';
import { StaffModule } from '../staff/staff.module';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Consultation,
      Ordonnance,
      Examen,
      Patient,
      ActeChirurgical,
      DossierMedical,
      Staff,
    ]),
    StaffModule, // Fournit StaffGuard et JwtService
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
  ],
  controllers: [DashboardController, StatsController],
  providers: [DashboardService, StatsService],
})
export class DashboardModule {}
