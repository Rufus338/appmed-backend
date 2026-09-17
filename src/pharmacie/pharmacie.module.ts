import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PharmacieController } from './pharmacie.controller';
import { PharmacieService } from './pharmacie.service';
import { Medicament } from './medicament.entity';
import { Stock } from './stock.entity';
import { EntreeStock } from './entree-stock.entity';
import { LigneEntree } from './ligne-entree.entity';
import { SortieStock } from './sortie-stock.entity';
import { LigneSortie } from './ligne-sortie.entity';
import { Dispensation } from './dispensation.entity';
import { LigneDispensation } from './ligne-dispensation.entity';
import { Inventaire } from './inventaire.entity';
import { LigneInventaire } from './ligne-inventaire.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { User } from '../user/user.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { PaginationModule } from '../common/pagination/pagination.module';
import { CurrencyModule } from '../common/currency/currency.module';
import { FacturationModule } from '../facturation/facturation.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { SubscriptionModule } from '../subscription/subscription.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { PharmacyGuard } from '../subscription/guards/pharmacy.guard';
// Phase 0 — Nouvelles entités
import { LotMedicament } from './lot-medicament.entity';
import { Depot } from './depot.entity';
import { LigneOrdonnance } from './ligne-ordonnance.entity';
import { MouvementStockHistorique } from './mouvement-historique.entity';
// Phase 1 — Transferts
import { TransfertStock } from './transfert-stock.entity';
// Phase 2-3 — Entités supplémentaires
import { AlerteStock } from './alerte-stock.entity';
import { SubstitutionMedicament } from './substitution.entity';
// Phase 0 — Services
import { LotService } from './services/lot.service';
import { DepotService } from './services/depot.service';
// Phase 1 — Services
import { TransfertService } from './services/transfert.service';
// Phase 2 — Services
import { OrdonnancePharmacieService } from './services/ordonnance-pharmacie.service';
import { SubstitutionService } from './services/substitution.service';
// Phase 3 — Services
import { AlertePharmacieService } from './services/alerte-pharmacie.service';
import { FacturationPharmacieService } from './services/facturation-pharmacie.service';
import { StupefiantService } from './services/stupefiant.service';
import { WorkQueueService } from './services/work-queue.service';
import { MedicationService } from './services/medication.service';
import { StockService } from './services/stock.service';
import { DispensationService } from './services/dispensation.service';
import { EmarService } from './services/emar.service';
// Phase 0 — Contrôleurs
import { LotController } from './controllers/lot.controller';
import { DepotController } from './controllers/depot.controller';
// Phase 1 — Contrôleurs
import { TransfertController } from './controllers/transfert.controller';
// Phase 2-3 — Contrôleurs
import { OrdonnancePharmacieController } from './controllers/ordonnance-pharmacie.controller';
import { SubstitutionController } from './controllers/substitution.controller';
import { AlerteController } from './controllers/alerte.controller';
import { PharmacieHealthController } from './controllers/health.controller';
import { PharmacieFhirController } from './controllers/fhir.controller';
// Phase 3 — Entités externes (facturation)
import { Facture } from '../facturation/facture.entity';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { Patient } from '../patient/patient.entity';
import { EmarAdministration } from './emar-administration.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Medicament,
      Stock,
      EntreeStock,
      LigneEntree,
      SortieStock,
      LigneSortie,
      Dispensation,
      LigneDispensation,
      Inventaire,
      LigneInventaire,
      Ordonnance,
      User,
      Identity,
      StaffMembership,
      // Phase 0 — Nouvelles entités
      LotMedicament,
      Depot,
      LigneOrdonnance,
      MouvementStockHistorique,
      // Phase 1 — Transferts
      TransfertStock,
      // Phase 2-3 — Entités supplémentaires
      AlerteStock,
      SubstitutionMedicament,
      // Phase 3 — Entités externes
      Facture,
      LigneFacture,
      Paiement,
      Patient,
      EmarAdministration,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    forwardRef(() => SubscriptionModule),
    forwardRef(() => DeploymentModule),
    forwardRef(() => FacturationModule),
    AuditModule,
    PaginationModule,
    CurrencyModule,
    CacheModule.register(),
    EventEmitterModule,
  ],
  controllers: [
    PharmacieController,
    // Phase 0
    LotController,
    DepotController,
    // Phase 1
    TransfertController,
    // Phase 2-3
    OrdonnancePharmacieController,
    SubstitutionController,
    AlerteController,
    PharmacieHealthController,
    PharmacieFhirController,
  ],
  providers: [
    PharmacieService,
    PharmacyGuard,
    // Phase 0
    LotService,
    DepotService,
    // Phase 1
    TransfertService,
    // Phase 2
    OrdonnancePharmacieService,
    SubstitutionService,
    // Phase 3
    AlertePharmacieService,
    FacturationPharmacieService,
    StupefiantService,
    WorkQueueService,
    MedicationService,
    StockService,
    DispensationService,
    EmarService,
  ],
  exports: [
    PharmacieService,
    PharmacyGuard,
    LotService,
    DepotService,
    TransfertService,
    OrdonnancePharmacieService,
    SubstitutionService,
    AlertePharmacieService,
    FacturationPharmacieService,
    StupefiantService,
  ],
})
export class PharmacieModule {}
