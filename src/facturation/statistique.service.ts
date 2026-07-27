import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository } from 'typeorm';
import { Facture, StatutFacture } from './facture.entity';
import { Paiement, StatutPaiement } from './paiement.entity';
import { Caution, StatutCaution } from './caution.entity';
import { CurrencyService } from '../common/currency/currency.service';
import { CacheKeys } from '../common/cache/cache-keys';

@Injectable()
export class StatistiqueService {
  private readonly logger = new Logger(StatistiqueService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Facture) private factureRepo: Repository<Facture>,
    @InjectRepository(Paiement) private paiementRepo: Repository<Paiement>,
    @InjectRepository(Caution) private cautionRepo: Repository<Caution>,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly currencyService: CurrencyService,
  ) {}

  async getFacturation(userId: number, startDate?: Date, endDate?: Date) {
    const cacheVer = await this.getCacheVersion(userId);
    const ck = `${this.cacheKeys.statsFacturation(userId, startDate?.toISOString(), endDate?.toISOString())}:global:v${cacheVer}`;
    const cached = await this.cache.get<any>(ck);
    if (cached) return cached;

    const baseQb = this.factureRepo.createQueryBuilder('facture').where('facture.userId = :userId', { userId });
    if (startDate) baseQb.andWhere('facture.dateFacture >= :startDate', { startDate });
    if (endDate) baseQb.andWhere('facture.dateFacture <= :endDate', { endDate });

    const [summary, monthly] = await Promise.all([
      baseQb.clone()
        .select('COUNT(*)', 'totalFactures')
        .addSelect(`SUM(CASE WHEN facture.statut = :payee OR facture.montantRestant <= 0 THEN 1 ELSE 0 END)`, 'facturesPayees')
        .addSelect(`SUM(CASE WHEN facture.montantRestant > 0 THEN 1 ELSE 0 END)`, 'facturesNonPayees')
        .addSelect(`SUM(CASE WHEN facture.statut = :validee THEN 1 ELSE 0 END)`, 'facturesValidees')
        .addSelect(`SUM(CASE WHEN facture.statut = :brouillon THEN 1 ELSE 0 END)`, 'facturesBrouillon')
        .addSelect(`SUM(CASE WHEN facture.statut = :annulee THEN 1 ELSE 0 END)`, 'facturesAnnulees')
        .addSelect('COALESCE(SUM(facture.montantHT),0)', 'montantTotalHT')
        .addSelect('COALESCE(SUM(facture.montantTTC),0)', 'montantTotalTTC')
        .addSelect('COALESCE(SUM(facture.montantNet),0)', 'montantTotalNet')
        .addSelect('COALESCE(SUM(facture.montantPaye),0)', 'montantTotalPaye')
        .addSelect('COALESCE(SUM(facture.montantRestant),0)', 'montantTotalRestant')
        .addSelect('COALESCE(SUM(facture.montantRemise),0)', 'montantTotalRemises')
        .addSelect(`COALESCE(SUM(CASE WHEN facture.statut = :payee OR facture.montantRestant <= 0 THEN facture.montantNet ELSE 0 END),0)`, 'montantPaye')
        .addSelect(`COALESCE(SUM(CASE WHEN facture.montantRestant > 0 THEN facture.montantRestant ELSE 0 END),0)`, 'montantNonPaye')
        .setParameters({ payee: StatutFacture.PAYEE, validee: StatutFacture.VALIDEE, brouillon: StatutFacture.BROUILLON, annulee: StatutFacture.ANNULEE })
        .getRawOne(),
      baseQb.clone()
        .select(`TO_CHAR(facture.dateFacture, 'YYYY-MM')`, 'mois')
        .addSelect('COUNT(*)', 'total').addSelect(`SUM(CASE WHEN facture.montantRestant <= 0 THEN 1 ELSE 0 END)`, 'payees')
        .addSelect(`SUM(CASE WHEN facture.montantRestant > 0 THEN 1 ELSE 0 END)`, 'nonPayees')
        .addSelect(`COALESCE(SUM(CASE WHEN facture.montantRestant <= 0 THEN facture.montantNet ELSE 0 END),0)`, 'montantPaye')
        .addSelect(`COALESCE(SUM(CASE WHEN facture.montantRestant > 0 THEN facture.montantRestant ELSE 0 END),0)`, 'montantNonPaye')
        .groupBy('mois').orderBy('mois', 'ASC').getRawMany(),
    ]);

    const r = summary || {};
    const result = {
      periode: { startDate: startDate || null, endDate: endDate || null },
      resume: {
        totalFactures: Number(r.totalFactures || 0), facturesPayees: Number(r.facturesPayees || 0),
        facturesNonPayees: Number(r.facturesNonPayees || 0), facturesValidees: Number(r.facturesValidees || 0),
        facturesBrouillon: Number(r.facturesBrouillon || 0), facturesAnnulees: Number(r.facturesAnnulees || 0),
      },
      montants: {
        totalHT: Number(r.montantTotalHT || 0), totalTTC: Number(r.montantTotalTTC || 0),
        totalNet: Number(r.montantTotalNet || 0), totalPaye: Number(r.montantTotalPaye || 0),
        totalRestant: Number(r.montantTotalRestant || 0), totalRemises: Number(r.montantTotalRemises || 0),
        montantPaye: Number(r.montantPaye || 0), montantNonPaye: Number(r.montantNonPaye || 0),
      },
      statsParMois: (monthly || []).map((row: any) => ({
        mois: row.mois, total: Number(row.total || 0), payees: Number(row.payees || 0),
        nonPayees: Number(row.nonPayees || 0), montantPaye: Number(row.montantPaye || 0),
        montantNonPaye: Number(row.montantNonPaye || 0),
      })),
    };

    await this.cache.set(ck, result, this.cacheKeys.TTL.STATS * 1000);
    return result;
  }

  async getMoyensPaiement(userId: number, startDate?: Date, endDate?: Date) {
    const cacheVer = await this.getCacheVersion(userId);
    const ck = `${this.cacheKeys.statsFacturation(userId, startDate?.toISOString(), endDate?.toISOString())}:payments:v${cacheVer}`;
    const cached = await this.cache.get<any>(ck);
    if (cached) return cached;

    const qb = this.paiementRepo.createQueryBuilder('p').leftJoin('p.facture', 'f')
      .select('p.modePaiement', 'moyen').addSelect('COUNT(*)', 'nombre')
      .addSelect('COALESCE(SUM(p.montant),0)', 'montant')
      .where('f.userId = :userId', { userId }).andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE });
    if (startDate) qb.andWhere('p.datePaiement >= :startDate', { startDate });
    if (endDate) qb.andWhere('p.datePaiement <= :endDate', { endDate });
    const rows = await qb.groupBy('p.modePaiement').getRawMany();
    const total = rows.reduce((s: number, r: any) => s + Number(r.nombre || 0), 0);
    const montantTotal = rows.reduce((s: number, r: any) => s + Number(r.montant || 0), 0);
    const result = {
      moyensPaiement: rows.map((r: any) => ({ moyen: r.moyen, nombre: Number(r.nombre || 0), montant: Number(r.montant || 0), pourcentage: total > 0 ? (Number(r.nombre) / total) * 100 : 0 })),
      totalPaiements: total, montantTotal,
    };
    await this.cache.set(ck, result, this.cacheKeys.TTL.STATS * 1000);
    return result;
  }

  async getCautions(userId: number) {
    const stats = await this.cautionRepo.createQueryBuilder('c')
      .select('COUNT(*)', 'totalCautions')
      .addSelect('COALESCE(SUM(c.montant),0)', 'montantTotalCautions')
      .addSelect('COALESCE(SUM(c.montantUtilise),0)', 'montantTotalUtilise')
      .addSelect('COALESCE(SUM(c.montantRembourse),0)', 'montantTotalRembourse')
      .addSelect('COALESCE(SUM(c.soldeDisponible),0)', 'soldeTotalDisponible')
      .addSelect(`SUM(CASE WHEN c.statut = :actif THEN 1 ELSE 0 END)`, 'cautionsActives')
      .addSelect(`SUM(CASE WHEN c.statut = :remb THEN 1 ELSE 0 END)`, 'cautionsRemboursees')
      .setParameters({ actif: StatutCaution.ACTIVE, remb: StatutCaution.REMBOURSEE })
      .where('c.userId = :userId', { userId }).getRawOne() as any;
    return {
      totalCautions: Number(stats?.totalCautions || 0), montantTotalCautions: Number(stats?.montantTotalCautions || 0),
      montantTotalUtilise: Number(stats?.montantTotalUtilise || 0), montantTotalRembourse: Number(stats?.montantTotalRembourse || 0),
      soldeTotalDisponible: Number(stats?.soldeTotalDisponible || 0), cautionsActives: Number(stats?.cautionsActives || 0),
      cautionsRemboursees: Number(stats?.cautionsRemboursees || 0),
    };
  }

  /** Statistiques par professionnel de santé */
  async getStatsByProfessionnel(userId: number, startDate?: Date, endDate?: Date) {
    const qb = this.factureRepo.createQueryBuilder('facture')
      .leftJoin('facture.consultation', 'consultation')
      .leftJoin('facture.creeParMembership', 'membership')
      .leftJoin('membership.identity', 'identity')
      .select('facture.creeParMembershipId', 'membershipId')
      .addSelect('COALESCE(identity.firstName, \'Inconnu\')', 'prenom')
      .addSelect('COALESCE(identity.lastName, \'\')', 'nom')
      .addSelect('COUNT(DISTINCT facture.id)', 'nbFactures')
      .addSelect('COALESCE(SUM(facture.montantNet), 0)', 'montantFacture')
      .addSelect('COALESCE(SUM(facture.montantPaye), 0)', 'montantEncaisse')
      .addSelect('COALESCE(SUM(facture.montantRestant), 0)', 'montantRestant')
      .addSelect('COUNT(DISTINCT consultation.id)', 'nbConsultations')
      .where('facture.userId = :userId', { userId })
      .andWhere('facture.creeParMembershipId IS NOT NULL')
      .groupBy('facture.creeParMembershipId')
      .addGroupBy('identity.firstName')
      .addGroupBy('identity.lastName')
      .orderBy('montantFacture', 'DESC');

    if (startDate) qb.andWhere('facture.dateFacture >= :startDate', { startDate });
    if (endDate) qb.andWhere('facture.dateFacture <= :endDate', { endDate });

    return qb.getRawMany();
  }

  private async getCacheVersion(userId: number): Promise<number> {
    const vk = `facturation:cache-version:${userId}`;
    const v = await this.cache.get<number>(vk);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    await this.cache.set(vk, 1, 86400000);
    return 1;
  }
}
