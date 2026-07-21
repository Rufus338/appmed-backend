import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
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
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { SubscriptionModule } from '../subscription/subscription.module';
import { PharmacyGuard } from '../subscription/guards/pharmacy.guard';
// Phase 0 — Nouvelles entités
import { LotMedicament } from './lot-medicament.entity';
import { Depot } from './depot.entity';
import { LigneOrdonnance } from './ligne-ordonnance.entity';
import { MouvementStockHistorique } from './mouvement-historique.entity';
// Phase 0 — Nouveaux services
import { LotService } from './services/lot.service';
import { DepotService } from './services/depot.service';
// Phase 0 — Nouveaux contrôleurs
import { LotController } from './controllers/lot.controller';
import { DepotController } from './controllers/depot.controller';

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
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    forwardRef(() => SubscriptionModule),
    AuditModule,
    PaginationModule,
    CurrencyModule,
    CacheModule.register(),
  ],
  controllers: [
    PharmacieController,
    // Phase 0 — Nouveaux contrôleurs
    LotController,
    DepotController,
  ],
  providers: [
    PharmacieService,
    PharmacyGuard,
    // Phase 0 — Nouveaux services
    LotService,
    DepotService,
  ],
  exports: [
    PharmacieService,
    PharmacyGuard,
    // Phase 0 — Exports pour les autres modules
    LotService,
    DepotService,
  ],
})
export class PharmacieModule {}
