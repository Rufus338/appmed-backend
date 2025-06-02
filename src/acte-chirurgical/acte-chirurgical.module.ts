import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ActeChirurgical,
      Patient,
      Consultation,
      DossierMedical, // entités nécessaires
    ]),
    StaffModule, // Injection de StaffGuard (avec JwtService)
  ],
  providers: [ActeChirurgicalService],
  exports: [ActeChirurgicalService], // Correction ici
})
export class ActeChirurgicalModule {}
