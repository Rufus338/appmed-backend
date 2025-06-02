import { Module } from '@nestjs/common';
import { IAService } from './ia.service';
import { IAController } from './ia.controller';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { LoggerModule } from '../common/logger/logger.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Consultation, Examen, DossierMedical, Patient]),
    LoggerModule, // <-- Ajout du LoggerModule
  ],
  controllers: [IAController],
  providers: [IAService],
  exports: [IAService], // Doit être présent
})
export class IAModule {}
