import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrintController } from './print.controller';
import { PrintService } from './print.service';
import { PrintPdfService } from './print-pdf.service';
import { PrintTokenService } from './print-token.service';
import { PrintRenderService } from './render/print-render.service';
import { PrintRenderController } from './render/print-render.controller';
import {
  PrintSessionController,
  PrintTokenDataController,
} from './print-token.controller';
import { User } from '../user/user.entity';
import { Facture } from '../facturation/facture.entity';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { Assurance } from '../facturation/assurance.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { FacturationModule } from '../facturation/facturation.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { RedisCacheModule } from '../cache/redis-cache.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Facture,
      LigneFacture,
      Paiement,
      Assurance,
      Consultation,
      Examen,
      Ordonnance,
      Patient,
      StaffMembership,
    ]),
    forwardRef(() => FacturationModule),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    RedisCacheModule,
  ],
  controllers: [
    PrintController,
    PrintSessionController,
    PrintTokenDataController,
    PrintRenderController,
  ],
  providers: [
    PrintService,
    PrintPdfService,
    PrintTokenService,
    PrintRenderService,
  ],
  exports: [PrintService, PrintPdfService, PrintTokenService],
})
export class PrintModule {}
