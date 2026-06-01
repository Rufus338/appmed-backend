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
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    forwardRef(() => SubscriptionModule),
    AuditModule,
    PaginationModule,
    CurrencyModule,
    CacheModule.register(),
  ],
  controllers: [PharmacieController],
  providers: [PharmacieService, PharmacyGuard],
  exports: [PharmacieService, PharmacyGuard],
})
export class PharmacieModule {}
