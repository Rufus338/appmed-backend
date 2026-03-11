import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FacturationController } from './facturation.controller';
import { FacturationService } from './facturation.service';
import { Facture } from './facture.entity';
import { LigneFacture } from './ligne-facture.entity';
import { Paiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { Assurance } from './assurance.entity';
import { Tarif } from './tarif.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { PaginationModule } from '../common/pagination/pagination.module';
import { CurrencyModule } from '../common/currency/currency.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Facture,
      LigneFacture,
      Paiement,
      Remise,
      Assurance,
      Tarif,
      Dispensation,
      Consultation,
      Hospitalization,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    PaginationModule,
    CurrencyModule,
  ],
  controllers: [FacturationController],
  providers: [FacturationService],
  exports: [FacturationService],
})
export class FacturationModule {}

