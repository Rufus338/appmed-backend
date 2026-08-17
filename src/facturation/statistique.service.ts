import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Repository } from 'typeorm';
import { Facture, StatutFacture, SourceRevenu } from './facture.entity';
import { Paiement, StatutPaiement, ModePaiement } from './paiement.entity';
import { Caution, StatutCaution } from './caution.entity';
import { Assurance } from './assurance.entity';
import { CurrencyService } from '../common/currency/currency.service';
import { CacheKeys } from '../common/cache/cache-keys';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';

/**
 * Libellés d'affichage des sources de revenu (activités de soins).
 * Une seule source de vérité côté backend, réutilisée par les agrégats.
 */
export const SOURCE_REVENU_LABELS: Record<string, string> = {
  [SourceRevenu.CONSULTATION]: 'Consultation',
  [SourceRevenu.PHARMACIE]: 'Pharmacie',
  [SourceRevenu.LABORATOIRE]: 'Laboratoire',
  [SourceRevenu.IMAGERIE]: 'Imagerie',
  [SourceRevenu.HOSPITALISATION]: 'Hospitalisation',
  [SourceRevenu.SOINS_INFIRMIERS]: 'Soins infirmiers',
  [SourceRevenu.ACTES_CHIRURGICAUX]: 'Actes chirurgicaux',
  [SourceRevenu.URGENCES]: 'Urgences',
  [SourceRevenu.AUTRE]: 'Autres',
};

@Injectable()
export class StatistiqueService {
  private readonly logger = new Logger(StatistiqueService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Facture) private factureRepo: Repository<Facture>,
    @InjectRepository(Paiement) private paiementRepo: Repository<Paiement>,
    @InjectRepository(Caution) private cautionRepo: Repository<Caution>,
    @InjectRepository(Assurance) private assuranceRepo: Repository<Assurance>,
    @InjectRepository(HospitalizationFollowUp)
    private followupRepo: Repository<HospitalizationFollowUp>,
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
      .leftJoin('membership.roles', 'mr')
      .select('facture.creeParMembershipId', 'membershipId')
      .addSelect('COALESCE(identity.prenom, \'Inconnu\')', 'prenom')
      .addSelect('COALESCE(identity.nom, \'\')', 'nom')
      .addSelect('COALESCE(identity.postnom, \'\')', 'postnom')
      // ✅ Rôle / type d'activité du professionnel (agrégé : un membership peut
      // avoir plusieurs rôles) — pour un classement nuancé (pas purement financier).
      // NOTE : `role` est un enum PostgreSQL → cast `::text` obligatoire pour STRING_AGG.
      // Noms de colonnes SQL réels (valid_from / valid_to) car SQL brut.
      .addSelect(
        `COALESCE(STRING_AGG(DISTINCT mr.role::text, ', ') FILTER (WHERE mr.valid_from <= NOW() AND (mr.valid_to IS NULL OR mr.valid_to > NOW())), '')`,
        'roles',
      )
      .addSelect('COUNT(DISTINCT facture.id)', 'nbFactures')
      .addSelect('COALESCE(SUM(facture.montantNet), 0)', 'montantFacture')
      .addSelect('COALESCE(SUM(facture.montantPaye), 0)', 'montantEncaisse')
      .addSelect('COALESCE(SUM(facture.montantRestant), 0)', 'montantRestant')
      .addSelect('COUNT(DISTINCT consultation.id)', 'nbConsultations')
      // ✅ VOLUME D'ACTIVITÉ PAR SOURCE DE REVENU (facturé par le professionnel) :
      // actes chirurgicaux, soins infirmiers, pharmacie, labo/imagerie.
      // (Hospitalisation N'EST PAS compté ici : on compte les SUIVIS RÉALISÉS
      // via hospitalization_followup ci-dessous, pas les créations de factures.)
      .addSelect(
        `COUNT(DISTINCT CASE WHEN facture.sourceRevenu = :srcActes THEN facture.id END)`,
        'nbActesChirurgicaux',
      )
      .addSelect(
        `COUNT(DISTINCT CASE WHEN facture.sourceRevenu = :srcSoins THEN facture.id END)`,
        'nbSoinsInfirmiers',
      )
      .addSelect(
        `COUNT(DISTINCT CASE WHEN facture.sourceRevenu = :srcPharmacie THEN facture.id END)`,
        'nbPharmacie',
      )
      .addSelect(
        `COUNT(DISTINCT CASE WHEN facture.sourceRevenu IN (:...srcLaboImagerie) THEN facture.id END)`,
        'nbExamens',
      )
      .where('facture.userId = :userId', { userId })
      .andWhere('facture.creeParMembershipId IS NOT NULL')
      .setParameters({
        srcActes: SourceRevenu.ACTES_CHIRURGICAUX,
        srcSoins: SourceRevenu.SOINS_INFIRMIERS,
        srcPharmacie: SourceRevenu.PHARMACIE,
        srcLaboImagerie: [SourceRevenu.LABORATOIRE, SourceRevenu.IMAGERIE],
      })
      .groupBy('facture.creeParMembershipId')
      .addGroupBy('identity.prenom')
      .addGroupBy('identity.nom')
      .addGroupBy('identity.postnom')
      .orderBy('"montantFacture"', 'DESC');

    if (startDate) qb.andWhere('facture.dateFacture >= :startDate', { startDate });
    if (endDate) qb.andWhere('facture.dateFacture <= :endDate', { endDate });

    const rows = await qb.getRawMany();

    // ── SUIVIS D'HOSPITALISATION RÉALISÉS par professionnel ───────────────
    // Compte le nombre de followups (suivis) effectués par chaque membre du
    // staff (staffMembershipId), rattachés à une hospitalisation de la structure.
    // dateTime = date du suivi (filtre période).
    const followupQb = this.followupRepo
      .createQueryBuilder('fu')
      .innerJoin('fu.hospitalization', 'h')
      .select('fu.staffMembershipId', 'membershipId')
      .addSelect('COUNT(DISTINCT fu.id)', 'nbSuivisHospitalisation')
      .where('h.userId = :userId', { userId })
      .groupBy('fu.staffMembershipId');
    if (startDate) followupQb.andWhere('fu.dateTime >= :startDate', { startDate });
    if (endDate) followupQb.andWhere('fu.dateTime <= :endDate', { endDate });
    const followupRows = await followupQb.getRawMany();

    // Fusion : attacher nbSuivisHospitalisation à chaque ligne professionnel
    const suivisByMembership = new Map<string, number>();
    for (const row of followupRows || []) {
      suivisByMembership.set(String(row.membershipId), Number(row.nbSuivisHospitalisation || 0));
    }
    for (const row of rows) {
      row.nbSuivisHospitalisation = suivisByMembership.get(String(row.membershipId)) || 0;
    }

    return rows;
  }

  async getStatsAssurances(userId: number, assuranceId?: number, startDate?: Date, endDate?: Date) {
    const qb = this.factureRepo.createQueryBuilder('f')
      .leftJoin('f.assurance', 'a').leftJoin('f.patient', 'p')
      .select('f.assuranceId', 'assuranceId')
      .addSelect('a.nom', 'assuranceNom')
      .addSelect('COUNT(DISTINCT f.id)', 'nbFactures')
      .addSelect('COUNT(DISTINCT f.patientId)', 'patientsCouverts')
      .addSelect('COALESCE(SUM(f.montantTTC),0)', 'montantTotalFacture')
      // CRÉANCE : la part assurée non encore réglée par l'assureur
      .addSelect('COALESCE(SUM(f.montantAssurance),0)', 'montantPriseEnCharge')
      .addSelect('COALESCE(SUM(f.montantPatient),0)', 'montantRestantPatient')
      // Encaissé réellement par l'assureur : Σ paiements mode ASSURANCE VALIDE
      .addSelect(`COALESCE(SUM((SELECT COALESCE(SUM(p.montant),0) FROM paiement p
        WHERE p.facture_id = f.id AND p."modePaiement" = :modeAssurance AND p.statut = :statutValide)),0)`, 'montantDejaRegle')
      .where('f.userId = :userId', { userId })
      .andWhere('f.assuranceId IS NOT NULL');
    if (assuranceId) qb.andWhere('f.assuranceId = :assuranceId', { assuranceId });
    if (startDate) qb.andWhere('f.dateFacture >= :startDate', { startDate });
    if (endDate) qb.andWhere('f.dateFacture <= :endDate', { endDate });
    qb.groupBy('f.assuranceId').addGroupBy('a.nom').orderBy('"montantTotalFacture"', 'DESC');
    qb.setParameters({ modeAssurance: 'ASSURANCE', statutValide: 'VALIDE' });

    const rows = await qb.getRawMany();
    const total = rows.reduce((s: any, r: any) => ({
      nbFactures: s.nbFactures + Number(r.nbFactures || 0),
      patientsCouverts: s.patientsCouverts + Number(r.patientsCouverts || 0),
      montantTotalFacture: s.montantTotalFacture + Number(r.montantTotalFacture || 0),
      montantPriseEnCharge: s.montantPriseEnCharge + Number(r.montantPriseEnCharge || 0),
      montantRestantPatient: s.montantRestantPatient + Number(r.montantRestantPatient || 0),
      montantDejaRegle: s.montantDejaRegle + Number(r.montantDejaRegle || 0),
      montantRestantARecouvrer: s.montantRestantARecouvrer + Number(r.montantRestantARecouvrer || 0),
    }), { nbFactures: 0, patientsCouverts: 0, montantTotalFacture: 0, montantPriseEnCharge: 0, montantRestantPatient: 0, montantDejaRegle: 0, montantRestantARecouvrer: 0 });

    const stats = rows.map((r: any) => {
      const montantPriseEnCharge = Number(r.montantPriseEnCharge || 0);
      const montantDejaRegle = Number(r.montantDejaRegle || 0);
      return {
        assurance: { id: Number(r.assuranceId), nom: r.assuranceNom || `Assurance #${r.assuranceId}` },
        patientsCouverts: Number(r.patientsCouverts || 0),
        nbFactures: Number(r.nbFactures || 0),
        montantTotalFacture: Number(r.montantTotalFacture || 0),
        montantPriseEnCharge,
        montantRestantPatient: Number(r.montantRestantPatient || 0),
        montantDejaRegle,
        // Solde = créance totale − montant réellement réglé par l'assureur
        montantRestantARecouvrer: Math.max(0, montantPriseEnCharge - montantDejaRegle),
      };
    });

    // Recalculer le total sur les soldes réels
    total.montantRestantARecouvrer = stats.reduce((s, st) => s + st.montantRestantARecouvrer, 0);

    return { stats, total };
  }

  // ============================================================
  // CHIFFRE D'AFFAIRES PAR ACTIVITÉ (source de revenu)
  // ============================================================

  /**
   * CA facturé / encaissé / créances par activité (source de revenu).
   *
   * - CA FACTURÉ  : somme des montants nets des factures de la période
   *                 (dateFacture), rattachées à leur source de revenu.
   * - CA ENCAISSÉ : somme des paiements VALIDES réellement reçus dans la
   *                 période (datePaiement), rattachés à la source de revenu
   *                 de leur facture. Les paiements partiels comptent
   *                 uniquement pour le montant réellement encaissé.
   * - CRÉANCES    : solde restant (montantRestant) des factures de la période.
   * - Contribution : part de chaque activité dans le CA facturé total.
   *
   * Attribution AUTOMATIQUE : chaque facture porte `source_revenu`, définie à la
   * génération par le workflow (consultation, pharmacie, laboratoire, imagerie,
   * hospitalisation, soins infirmiers, actes chirurgicaux…). Aucune saisie manuelle.
   * Tenant Isolation : toutes les requêtes sont filtrées par `userId` (structure).
   */
  async getStatsParActivite(userId: number, startDate?: Date, endDate?: Date) {
    const cacheVer = await this.getCacheVersion(userId);
    const ck = `${this.cacheKeys.statsFacturation(userId, startDate?.toISOString(), endDate?.toISOString())}:by-activite:v${cacheVer}`;
    const cached = await this.cache.get<any>(ck);
    if (cached) return cached;

    // ── Factures par activité (CA facturé + créances) ─────────────────────
    const factureQb = this.factureRepo
      .createQueryBuilder('f')
      .select('COALESCE(f.sourceRevenu, :defautSource)', 'activite')
      .addSelect('COALESCE(SUM(f.montantNet), 0)', 'caFacture')
      .addSelect('COALESCE(SUM(f.montantRestant), 0)', 'creances')
      .addSelect('COALESCE(SUM(f.montantAssurance), 0)', 'montantAssurance')
      .addSelect('COALESCE(SUM(f.montantPatient), 0)', 'montantPatient')
      .addSelect('COUNT(*)', 'nbFactures')
      .where('f.userId = :userId', { userId })
      .andWhere('f.statut <> :annulee', { annulee: StatutFacture.ANNULEE })
      .setParameter('defautSource', SourceRevenu.AUTRE)
      .groupBy('f.sourceRevenu');
    if (startDate) factureQb.andWhere('f.dateFacture >= :startDate', { startDate });
    if (endDate) factureQb.andWhere('f.dateFacture <= :endDate', { endDate });
    const factureRows = await factureQb.getRawMany();

    // ── Paiements par activité + mode (CA encaissé + financement) ─────────
    const paiementQb = this.paiementRepo
      .createQueryBuilder('p')
      .innerJoin('p.facture', 'f')
      .select('COALESCE(f.sourceRevenu, :defautSource)', 'activite')
      .addSelect('p.modePaiement', 'mode')
      .addSelect('COALESCE(SUM(p.montant), 0)', 'montant')
      .where('f.userId = :userId', { userId })
      .andWhere('p.statut = :valide', { valide: StatutPaiement.VALIDE })
      .setParameter('defautSource', SourceRevenu.AUTRE)
      .groupBy('f.sourceRevenu')
      .addGroupBy('p.modePaiement');
    if (startDate) paiementQb.andWhere('p.datePaiement >= :startDate', { startDate });
    if (endDate) paiementQb.andWhere('p.datePaiement <= :endDate', { endDate });
    const paiementRows = await paiementQb.getRawMany();

    const result = this.agregerStatsParActivite(factureRows, paiementRows, {
      startDate: startDate || null,
      endDate: endDate || null,
    });

    await this.cache.set(ck, result, this.cacheKeys.TTL.STATS * 1000);
    return result;
  }

  /**
   * CA facturé / encaissé / créances PAR DÉPARTEMENT.
   *
   * Les factures sont rattachées à un département via :
   *   - facture.consultation.department (consultations)
   *   - facture.hospitalization.department (hospitalisations)
   * Les factures sans département (pharmacie, labo, imagerie, actes…) sont
   * regroupées sous « Sans département ».
   *
   * Tenant Isolation : toutes les requêtes sont filtrées par `userId` (structure).
   */
  async getStatsParDepartement(userId: number, startDate?: Date, endDate?: Date) {
    const cacheVer = await this.getCacheVersion(userId);
    const ck = `${this.cacheKeys.statsFacturation(userId, startDate?.toISOString(), endDate?.toISOString())}:by-departement:v${cacheVer}`;
    const cached = await this.cache.get<any>(ck);
    if (cached) return cached;

    // ── CA facturé + créances par département ─────────────────────────────
    const factureQb = this.factureRepo
      .createQueryBuilder('f')
      .leftJoin('f.consultation', 'c')
      .leftJoin('c.department', 'cd')
      .leftJoin('f.hospitalization', 'h')
      .leftJoin('h.department', 'hd')
      .select('COALESCE(cd.name, hd.name)', 'departement')
      .addSelect('COALESCE(cd.id, hd.id)', 'departmentId')
      .addSelect('COALESCE(SUM(f.montantNet), 0)', 'caFacture')
      .addSelect('COALESCE(SUM(f.montantRestant), 0)', 'creances')
      .addSelect('COALESCE(SUM(f.montantAssurance), 0)', 'montantAssurance')
      .addSelect('COUNT(*)', 'nbFactures')
      .where('f.userId = :userId', { userId })
      .andWhere('f.statut <> :annulee', { annulee: StatutFacture.ANNULEE })
      .groupBy('cd.name')
      .addGroupBy('cd.id')
      .addGroupBy('hd.name')
      .addGroupBy('hd.id');
    if (startDate) factureQb.andWhere('f.dateFacture >= :startDate', { startDate });
    if (endDate) factureQb.andWhere('f.dateFacture <= :endDate', { endDate });
    const factureRows = await factureQb.getRawMany();

    // ── CA encaissé par département (paiements VALIDES) ───────────────────
    const paiementQb = this.paiementRepo
      .createQueryBuilder('p')
      .innerJoin('p.facture', 'f')
      .leftJoin('f.consultation', 'c')
      .leftJoin('c.department', 'cd')
      .leftJoin('f.hospitalization', 'h')
      .leftJoin('h.department', 'hd')
      .select('COALESCE(cd.name, hd.name)', 'departement')
      .addSelect('COALESCE(SUM(p.montant), 0)', 'montant')
      .where('f.userId = :userId', { userId })
      .andWhere('p.statut = :valide', { valide: StatutPaiement.VALIDE })
      .groupBy('cd.name')
      .addGroupBy('hd.name');
    if (startDate) paiementQb.andWhere('p.datePaiement >= :startDate', { startDate });
    if (endDate) paiementQb.andWhere('p.datePaiement <= :endDate', { endDate });
    const paiementRows = await paiementQb.getRawMany();

    // ── Agrégation (fusion factures + paiements) ──────────────────────────
    const map = new Map<string, any>();
    const getOrCreate = (dep: string) => {
      let e = map.get(dep);
      if (!e) {
        e = { departement: dep, nbFactures: 0, caFacture: 0, caEncaisse: 0, creances: 0, creanceAssurance: 0, contribution: 0 };
        map.set(dep, e);
      }
      return e;
    };

    for (const row of factureRows || []) {
      const dep = row.departement || 'Sans département';
      const e = getOrCreate(dep);
      e.caFacture += Number(row.caFacture || 0);
      e.creances += Number(row.creances || 0);
      e.creanceAssurance += Number(row.montantAssurance || 0);
      e.nbFactures += Number(row.nbFactures || 0);
    }
    for (const row of paiementRows || []) {
      const dep = row.departement || 'Sans département';
      const e = getOrCreate(dep);
      e.caEncaisse += Number(row.montant || 0);
    }

    const total = { caFacture: 0, caEncaisse: 0, creances: 0, nbFactures: 0 };
    for (const e of map.values()) {
      total.caFacture += e.caFacture;
      total.caEncaisse += e.caEncaisse;
      total.creances += e.creances;
      total.nbFactures += e.nbFactures;
    }

    const parDepartement = Array.from(map.values())
      .map((e) => {
        e.contribution = total.caFacture > 0 ? (e.caFacture / total.caFacture) * 100 : 0;
        e.solde = e.caFacture - e.caEncaisse;
        return e;
      })
      .sort((a, b) => b.caFacture - a.caFacture);

    const result = {
      periode: { startDate: startDate || null, endDate: endDate || null },
      total,
      parDepartement,
    };

    await this.cache.set(ck, result, this.cacheKeys.TTL.STATS * 1000);
    return result;
  }

  /**
   * Agrège les lignes brutes (factures + paiements) en statistiques par activité.
   * Fonction pure (aucune requête) → facile à tester unitairement.
   */
  agregerStatsParActivite(
    factureRows: any[],
    paiementRows: any[],
    periode: { startDate?: Date | null; endDate?: Date | null },
  ) {
    const map = new Map<string, any>();

    const getOrCreate = (activite: string) => {
      let entry = map.get(activite);
      if (!entry) {
        entry = {
          activite,
          libelle: SOURCE_REVENU_LABELS[activite] || activite,
          nbFactures: 0,
          caFacture: 0,
          caEncaisse: 0,
          creances: 0,
          solde: 0,
          contribution: 0,
          tauxRecouvrement: 0,
          financement: {
            patient: 0, // encaissé patient (espèces, chèque, virement, mobile…)
            caution: 0, // encaissé via caution
            assurance: 0, // encaissé réellement réglé par l'assureur
            creanceAssurance: 0, // part assurée facturée non encore réglée
            partPatientFacture: 0, // part patient facturée (contractuelle)
          },
        };
        map.set(activite, entry);
      }
      return entry;
    };

    // Factures
    for (const row of factureRows || []) {
      const activite = row.activite || SourceRevenu.AUTRE;
      const entry = getOrCreate(activite);
      entry.caFacture += Number(row.caFacture || 0);
      entry.creances += Number(row.creances || 0);
      entry.financement.partPatientFacture += Number(row.montantPatient || 0);
      entry.financement.creanceAssurance += Number(row.montantAssurance || 0);
      entry.nbFactures += Number(row.nbFactures || 0);
    }

    // Paiements (paiements partiels → uniquement le montant réellement encaissé)
    for (const row of paiementRows || []) {
      const activite = row.activite || SourceRevenu.AUTRE;
      const entry = getOrCreate(activite);
      const montant = Number(row.montant || 0);
      entry.caEncaisse += montant;
      const mode = String(row.mode || '');
      if (mode === ModePaiement.ASSURANCE) {
        entry.financement.assurance += montant;
      } else if (mode === ModePaiement.CAUTION) {
        entry.financement.caution += montant;
      } else {
        entry.financement.patient += montant;
      }
    }

    // Créance assurance = part assurée facturée − règlements assureur reçus
    for (const entry of map.values()) {
      entry.financement.creanceAssurance = Math.max(
        0,
        entry.financement.creanceAssurance - entry.financement.assurance,
      );
    }

    const total = { caFacture: 0, caEncaisse: 0, creances: 0, solde: 0, nbFactures: 0 };
    for (const entry of map.values()) {
      total.caFacture += entry.caFacture;
      total.caEncaisse += entry.caEncaisse;
      total.creances += entry.creances;
      total.nbFactures += entry.nbFactures;
    }
    total.solde = total.caFacture - total.caEncaisse;

    const parActivite = Array.from(map.values())
      .map((entry) => {
        entry.contribution =
          total.caFacture > 0 ? (entry.caFacture / total.caFacture) * 100 : 0;
        entry.tauxRecouvrement =
          entry.caFacture > 0 ? (entry.caEncaisse / entry.caFacture) * 100 : 0;
        entry.solde = entry.caFacture - entry.caEncaisse;
        return entry;
      })
      .sort((a, b) => b.caFacture - a.caFacture);

    return {
      periode: {
        startDate: periode.startDate || null,
        endDate: periode.endDate || null,
      },
      total,
      parActivite,
    };
  }

  /**
   * Évolution mensuelle du CA facturé / encaissé par activité.
   * Retourne une série temporelle (mois) pivotée par activité.
   */
  async getEvolutionParActivite(userId: number, startDate?: Date, endDate?: Date) {
    // ── CA facturé mensuel par activité ────────────────────────────────────
    const factureQb = this.factureRepo
      .createQueryBuilder('f')
      .select(`TO_CHAR(f.dateFacture, 'YYYY-MM')`, 'mois')
      .addSelect('COALESCE(f.sourceRevenu, :defautSource)', 'activite')
      .addSelect('COALESCE(SUM(f.montantNet), 0)', 'caFacture')
      .where('f.userId = :userId', { userId })
      .andWhere('f.statut <> :annulee', { annulee: StatutFacture.ANNULEE })
      .setParameter('defautSource', SourceRevenu.AUTRE)
      .groupBy('mois')
      .addGroupBy('f.sourceRevenu')
      .orderBy('mois', 'ASC');
    if (startDate) factureQb.andWhere('f.dateFacture >= :startDate', { startDate });
    if (endDate) factureQb.andWhere('f.dateFacture <= :endDate', { endDate });
    const factureRows = await factureQb.getRawMany();

    // ── CA encaissé mensuel par activité ───────────────────────────────────
    const paiementQb = this.paiementRepo
      .createQueryBuilder('p')
      .innerJoin('p.facture', 'f')
      .select(`TO_CHAR(p.datePaiement, 'YYYY-MM')`, 'mois')
      .addSelect('COALESCE(f.sourceRevenu, :defautSource)', 'activite')
      .addSelect('COALESCE(SUM(p.montant), 0)', 'caEncaisse')
      .where('f.userId = :userId', { userId })
      .andWhere('p.statut = :valide', { valide: StatutPaiement.VALIDE })
      .setParameter('defautSource', SourceRevenu.AUTRE)
      .groupBy('mois')
      .addGroupBy('f.sourceRevenu')
      .orderBy('mois', 'ASC');
    if (startDate) paiementQb.andWhere('p.datePaiement >= :startDate', { startDate });
    if (endDate) paiementQb.andWhere('p.datePaiement <= :endDate', { endDate });
    const paiementRows = await paiementQb.getRawMany();

    // Pivot : { mois: { activite: { caFacture, caEncaisse } } }
    const parMois = new Map<string, any>();
    for (const row of factureRows || []) {
      const mois = row.mois;
      if (!parMois.has(mois)) parMois.set(mois, {});
      const bucket = parMois.get(mois);
      const activite = row.activite || SourceRevenu.AUTRE;
      bucket[activite] = bucket[activite] || { activite, libelle: SOURCE_REVENU_LABELS[activite] || activite, caFacture: 0, caEncaisse: 0 };
      bucket[activite].caFacture += Number(row.caFacture || 0);
    }
    for (const row of paiementRows || []) {
      const mois = row.mois;
      if (!parMois.has(mois)) parMois.set(mois, {});
      const bucket = parMois.get(mois);
      const activite = row.activite || SourceRevenu.AUTRE;
      bucket[activite] = bucket[activite] || { activite, libelle: SOURCE_REVENU_LABELS[activite] || activite, caFacture: 0, caEncaisse: 0 };
      bucket[activite].caEncaisse += Number(row.caEncaisse || 0);
    }

    const evolution = Array.from(parMois.entries())
      .map(([mois, bucket]) => ({
        mois,
        parActivite: Object.values(bucket).sort((a: any, b: any) => b.caFacture - a.caFacture),
      }))
      .sort((a, b) => (a.mois < b.mois ? -1 : 1));

    return {
      periode: { startDate: startDate || null, endDate: endDate || null },
      evolution,
    };
  }

  private async getCacheVersion(userId: number): Promise<number> {
    const vk = `facturation:cache-version:${userId}`;
    const v = await this.cache.get<number>(vk);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    await this.cache.set(vk, 1, 86400000);
    return 1;
  }
}
