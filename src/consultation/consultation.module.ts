import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Consultation } from './consultation.entity';
import { ConsultationService } from './consultation.service';
import { ConsultationController } from './consultation.controller';
import { JwtMiddleware } from '../auth/jwt.middleware';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { IAModule } from '../ia/ia.module'; // pour IAService
import { DossierMedicalModule } from '../dossier-medical/dossier-medical.module'; // pour DossierMedicalService
import { StaffModule } from '../staff/staff.module'; // pour StaffGuard et JwtService
import { ConsultationPolicy } from '../common/policies/consultation.policy'; // policy d'accès
import { JwtModule } from '@nestjs/jwt';
import compression from 'compression';

@Module({
  imports: [
    TypeOrmModule.forFeature([Consultation, Patient, Examen, Ordonnance]),
    IAModule,
    DossierMedicalModule,
    StaffModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
  ],
  controllers: [ConsultationController],
  providers: [ConsultationService, ConsultationPolicy],
  exports: [ConsultationService], // Doit être présent
})
export class ConsultationModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(JwtMiddleware).forRoutes('consultations');
  }
}
