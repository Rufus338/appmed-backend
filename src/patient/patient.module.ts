// src/patient/patient.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientController } from './patient.controller';
import { PatientService } from './patient.service';
import { Patient } from './patient.entity';
import { StaffModule } from '../staff/staff.module';
import { User } from '../user/user.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { JwtModule } from '@nestjs/jwt';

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
    ]),
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
    StaffModule,
  ],
  controllers: [PatientController],
  providers: [PatientService],
  exports: [PatientService],
})
export class PatientModule {}
