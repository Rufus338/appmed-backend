import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Examen } from './examens.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ExamenService } from './examens.service';
import { JwtMiddleware } from '../auth/jwt.middleware';
import { DossierMedicalModule } from '../dossier-medical/dossier-medical.module';
import { IAModule } from '../ia/ia.module';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService

@Module({
  imports: [
    TypeOrmModule.forFeature([Examen, Consultation, Ordonnance]),
    DossierMedicalModule,
    IAModule,
    StaffModule, // Injection de StaffGuard (avec JwtService)
  ],
  providers: [ExamenService],
  exports: [ExamenService], // Correction ici
})
export class ExamensModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(JwtMiddleware).forRoutes('examens');
    }
  }
