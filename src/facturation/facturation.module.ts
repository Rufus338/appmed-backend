import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { FacturationController } from './facturation.controller';
import { FacturationService } from './facturation.service';
import { FactureService } from './facture.service';
import { StatistiqueService } from './statistique.service';
import { FinancesEventListenerService } from './finances-event-listener.service';
import { CompteFinancierService } from './compte-financier.service';
import { AssuranceCalculationService } from './assurance-calculation.service';
import { PaymentAuthorizationService } from './payment-authorization.service';
import { DevisService } from './devis.service';
import { PackageMedicalService } from './package-medical.service';
import { CaisseService } from './caisse.service';
import { Facture } from './facture.entity';
import { LigneFacture } from './ligne-facture.entity';
import { Paiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { Assurance, PriseEnCharge } from './assurance.entity';
import { Tarif } from './tarif.entity';
import { Caution, MouvementCaution } from './caution.entity';
import { Caisse, MouvementCaisse } from './caisse.entity';
import { Devis, LigneDevis } from './devis.entity';
import { ExerciceComptable, PlanComptable, EcritureComptable, TauxChange } from './comptabilite.entity';
import { PackageMedical, PackageMedicalLigne } from './package-medical.entity';
import { CompteFinancier } from './compte-financier.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { LigneDispensation } from '../pharmacie/ligne-dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Department } from '../department/department.entity';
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
      PriseEnCharge,
      Tarif,
      Caution,
      MouvementCaution,
      CompteFinancier,
      Caisse,
      MouvementCaisse,
      Devis,
      LigneDevis,
      PackageMedical,
      PackageMedicalLigne,
      ExerciceComptable,
      PlanComptable,
      EcritureComptable,
      TauxChange,
      Dispensation,
      LigneDispensation,
      Consultation,
      Hospitalization,
      HospitalizationFollowUp,
      Department,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    AuditModule,
    PaginationModule,
    CurrencyModule,
    CacheModule.register(),
    EventEmitterModule, // ✅ Écoute des événements de facturation (acte-chirurgical.facturable, etc.)
  ],
  controllers: [FacturationController],
  providers: [
    FacturationService,
    FactureService,
    StatistiqueService,
    FinancesEventListenerService,
    CompteFinancierService,
    AssuranceCalculationService,
    PaymentAuthorizationService,
    DevisService,
    PackageMedicalService,
    CaisseService,
  ],
  exports: [FacturationService],
})
export class FacturationModule {}

