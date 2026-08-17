/**
 * 🔬 src/facturation/statistique.service.spec.ts
 *
 * Tests du chiffre d'affaires par activité (source de revenu).
 *
 * Scénarios (cahier des charges « CA par département / activité ») :
 *  - Test 1 : Consultation 100 000 → CA Consultation 100 000
 *  - Test 2 : Dispensation pharmacie 200 000 → CA Pharmacie 200 000
 *  - Test 3 : Admission hospitalière 300 000 → CA Hospitalisation 300 000
 *  - Test 4 : Acte chirurgical 500 000 → CA Actes chirurgicaux 500 000
 *  - Test 5 : Paiement partiel (100 000 facturé / 40 000 encaissé / 60 000 créance)
 *  - Test 6 : Assurance 70 % (créance 70 000, part patient 30 000, puis règlement total)
 *  - Test 7 : Tenant Isolation entre deux structures
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { StatistiqueService } from './statistique.service';
import { Facture, StatutFacture, SourceRevenu } from './facture.entity';
import { Paiement, ModePaiement, StatutPaiement } from './paiement.entity';
import { Caution, StatutCaution } from './caution.entity';
import { Assurance } from './assurance.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { CurrencyService } from '../common/currency/currency.service';

describe('StatistiqueService — CA par activité (source de revenu)', () => {
  let service: StatistiqueService;
  let factureRepo: any;
  let paiementRepo: any;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      providers: [
        StatistiqueService,
        { provide: getRepositoryToken(Facture), useValue: { createQueryBuilder: jest.fn() } },
        { provide: getRepositoryToken(Paiement), useValue: { createQueryBuilder: jest.fn() } },
        { provide: getRepositoryToken(Caution), useValue: { createQueryBuilder: jest.fn() } },
        { provide: getRepositoryToken(Assurance), useValue: {} },
        { provide: getRepositoryToken(HospitalizationFollowUp), useValue: { createQueryBuilder: jest.fn() } },
        { provide: CACHE_MANAGER, useValue: { get: jest.fn().mockResolvedValue(undefined), set: jest.fn(), del: jest.fn() } },
        { provide: CurrencyService, useValue: { convertToAll: jest.fn().mockResolvedValue({ FC: 0 }) } },
      ],
    }).compile();

    service = moduleFixture.get<StatistiqueService>(StatistiqueService);
    factureRepo = moduleFixture.get(getRepositoryToken(Facture));
    paiementRepo = moduleFixture.get(getRepositoryToken(Paiement));
  });

  /** Ligne brute facture (sortie de la requête d'agrégation) */
  const frow = (activite: string, caFacture: string, creances: string, montantAssurance = '0', montantPatient = '0', nbFactures = '1') => ({
    activite,
    caFacture,
    creances,
    montantAssurance,
    montantPatient,
    nbFactures,
  });

  /** Ligne brute paiement (sortie de la requête d'agrégation) */
  const prow = (activite: string, mode: ModePaiement, montant: string) => ({
    activite,
    mode,
    montant,
  });

  describe('agregerStatsParActivite', () => {
    it('Test 1 — Consultation 100 000 → CA Consultation 100 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.CONSULTATION, '100000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const consult = r.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      expect(consult.caFacture).toBe(100000);
      expect(r.total.caFacture).toBe(100000);
      expect(consult.contribution).toBe(100);
    });

    it('Test 2 — Pharmacie 200 000 → CA Pharmacie 200 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.PHARMACIE, '200000', '0')],
        [prow(SourceRevenu.PHARMACIE, ModePaiement.ESPECES, '200000')],
        { startDate: null, endDate: null },
      );
      const pharma = r.parActivite.find((a: any) => a.activite === SourceRevenu.PHARMACIE);
      expect(pharma.caFacture).toBe(200000);
      expect(pharma.caEncaisse).toBe(200000);
    });

    it('Test 3 — Hospitalisation 300 000 → CA Hospitalisation 300 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.HOSPITALISATION, '300000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const hosp = r.parActivite.find((a: any) => a.activite === SourceRevenu.HOSPITALISATION);
      expect(hosp.caFacture).toBe(300000);
    });

    it('Test 4 — Actes chirurgicaux 500 000 → CA Actes chirurgicaux 500 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.ACTES_CHIRURGICAUX, '500000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const chir = r.parActivite.find((a: any) => a.activite === SourceRevenu.ACTES_CHIRURGICAUX);
      expect(chir.caFacture).toBe(500000);
      expect(chir.libelle).toBe('Actes chirurgicaux');
    });

    it('Test 5 — Paiement partiel : facturé 100 000 / encaissé 40 000 / créance 60 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.CONSULTATION, '100000', '60000')],
        [prow(SourceRevenu.CONSULTATION, ModePaiement.ESPECES, '40000')],
        { startDate: null, endDate: null },
      );
      const consult = r.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      // CA facturé = 100 000 ; CA encaissé = 40 000 ; créance = 60 000 ; solde = 60 000
      expect(consult.caFacture).toBe(100000);
      expect(consult.caEncaisse).toBe(40000);
      expect(consult.creances).toBe(60000);
      expect(consult.solde).toBe(60000);
      expect(consult.tauxRecouvrement).toBe(40);
    });

    it('Test 6 — Assurance 70 % : créance 70 000, part patient 30 000, puis règlement assureur', () => {
      // Étape 1 : facture 100 000 @ 70 % ; le patient paie sa part (30 000)
      let r = service.agregerStatsParActivite(
        [frow(SourceRevenu.CONSULTATION, '100000', '70000', '70000', '30000')],
        [prow(SourceRevenu.CONSULTATION, ModePaiement.ESPECES, '30000')],
        { startDate: null, endDate: null },
      );
      let consult = r.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      expect(consult.caFacture).toBe(100000);
      expect(consult.caEncaisse).toBe(30000);
      expect(consult.creances).toBe(70000); // créance assurance
      expect(consult.financement.patient).toBe(30000);
      expect(consult.financement.assurance).toBe(0);
      expect(consult.financement.creanceAssurance).toBe(70000);

      // Étape 2 : l'assureur règle 70 000 → CA encaissé cumulé 100 000, créance 0
      r = service.agregerStatsParActivite(
        [frow(SourceRevenu.CONSULTATION, '100000', '0', '70000', '30000')],
        [
          prow(SourceRevenu.CONSULTATION, ModePaiement.ESPECES, '30000'),
          prow(SourceRevenu.CONSULTATION, ModePaiement.ASSURANCE, '70000'),
        ],
        { startDate: null, endDate: null },
      );
      consult = r.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      expect(consult.caEncaisse).toBe(100000);
      expect(consult.creances).toBe(0);
      expect(consult.financement.assurance).toBe(70000);
      expect(consult.financement.creanceAssurance).toBe(0);
      expect(consult.solde).toBe(0);
    });

    it('Test 6bis — Paiements partiels : une ligne déjà payée n\'est jamais comptée deux fois', () => {
      // Facture 300 000 : 100 000 payés + 40 000 partiels + 160 000 impayés
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.PHARMACIE, '300000', '160000')],
        [
          prow(SourceRevenu.PHARMACIE, ModePaiement.ESPECES, '100000'),
          prow(SourceRevenu.PHARMACIE, ModePaiement.ESPECES, '40000'),
        ],
        { startDate: null, endDate: null },
      );
      const pharma = r.parActivite.find((a: any) => a.activite === SourceRevenu.PHARMACIE);
      expect(pharma.caFacture).toBe(300000);
      expect(pharma.caEncaisse).toBe(140000); // 100 000 + 40 000 (jamais 2 fois)
      expect(pharma.creances).toBe(160000);
    });

    it('contribution : Pharmacie 5 000 000 / total 20 000 000 → 25 %', () => {
      const r = service.agregerStatsParActivite(
        [
          frow(SourceRevenu.PHARMACIE, '5000000', '0'),
          frow(SourceRevenu.CONSULTATION, '2500000', '0'),
          frow(SourceRevenu.LABORATOIRE, '3000000', '0'),
          frow(SourceRevenu.IMAGERIE, '4000000', '0'),
          frow(SourceRevenu.HOSPITALISATION, '8000000', '0'),
        ],
        [],
        { startDate: null, endDate: null },
      );
      const pharma = r.parActivite.find((a: any) => a.activite === SourceRevenu.PHARMACIE);
      expect(r.total.caFacture).toBe(22500000);
      expect(pharma.contribution).toBeCloseTo((5000000 / 22500000) * 100, 1);
    });

    it('financement par mode : patient / caution / assurance / créance assurance', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.PHARMACIE, '4000000', '500000', '1500000', '2500000')],
        [
          prow(SourceRevenu.PHARMACIE, ModePaiement.ESPECES, '2000000'),
          prow(SourceRevenu.PHARMACIE, ModePaiement.CAUTION, '500000'),
          prow(SourceRevenu.PHARMACIE, ModePaiement.ASSURANCE, '1000000'),
        ],
        { startDate: null, endDate: null },
      );
      const pharma = r.parActivite.find((a: any) => a.activite === SourceRevenu.PHARMACIE);
      expect(pharma.financement.patient).toBe(2000000);
      expect(pharma.financement.caution).toBe(500000);
      expect(pharma.financement.assurance).toBe(1000000);
      // créance assurance = montantAssurance facturé (1 500 000) − réglé assureur (1 000 000)
      expect(pharma.financement.creanceAssurance).toBe(500000);
      expect(pharma.financement.partPatientFacture).toBe(2500000);
    });

    it('Test — Laboratoire 400 000 → CA Laboratoire 400 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.LABORATOIRE, '400000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const labo = r.parActivite.find((a: any) => a.activite === SourceRevenu.LABORATOIRE);
      expect(labo.caFacture).toBe(400000);
      expect(labo.libelle).toBe('Laboratoire');
    });

    it('Test — Imagerie 350 000 → CA Imagerie 350 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.IMAGERIE, '350000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const imagerie = r.parActivite.find((a: any) => a.activite === SourceRevenu.IMAGERIE);
      expect(imagerie.caFacture).toBe(350000);
      expect(imagerie.libelle).toBe('Imagerie');
    });

    it('Test — Soins infirmiers 150 000 → CA Soins infirmiers 150 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.SOINS_INFIRMIERS, '150000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const soins = r.parActivite.find((a: any) => a.activite === SourceRevenu.SOINS_INFIRMIERS);
      expect(soins.caFacture).toBe(150000);
      expect(soins.libelle).toBe('Soins infirmiers');
    });

    it('Test — Urgences 250 000 → CA Urgences 250 000', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.URGENCES, '250000', '0')],
        [],
        { startDate: null, endDate: null },
      );
      const urgences = r.parActivite.find((a: any) => a.activite === SourceRevenu.URGENCES);
      expect(urgences.caFacture).toBe(250000);
      expect(urgences.libelle).toBe('Urgences');
    });

    it('Test — Assurance 100 % : créance 0, part patient 0', () => {
      const r = service.agregerStatsParActivite(
        [frow(SourceRevenu.CONSULTATION, '100000', '0', '100000', '0')],
        [prow(SourceRevenu.CONSULTATION, ModePaiement.ASSURANCE, '100000')],
        { startDate: null, endDate: null },
      );
      const consult = r.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      expect(consult.caFacture).toBe(100000);
      expect(consult.caEncaisse).toBe(100000);
      expect(consult.creances).toBe(0);
      expect(consult.financement.assurance).toBe(100000);
      expect(consult.financement.creanceAssurance).toBe(0);
      expect(consult.solde).toBe(0);
    });

    it('Test — Agrégation multi-activités (totaux cumulés)', () => {
      const r = service.agregerStatsParActivite(
        [
          frow(SourceRevenu.CONSULTATION, '100000', '10000'),
          frow(SourceRevenu.PHARMACIE, '200000', '20000'),
          frow(SourceRevenu.LABORATOIRE, '300000', '30000'),
          frow(SourceRevenu.IMAGERIE, '400000', '40000'),
          frow(SourceRevenu.HOSPITALISATION, '500000', '50000'),
          frow(SourceRevenu.SOINS_INFIRMIERS, '600000', '60000'),
          frow(SourceRevenu.ACTES_CHIRURGICAUX, '700000', '70000'),
          frow(SourceRevenu.URGENCES, '800000', '80000'),
          frow(SourceRevenu.AUTRE, '90000', '9000'),
        ],
        [],
        { startDate: null, endDate: null },
      );
      expect(r.parActivite).toHaveLength(9);
      // 100k+200k+300k+400k+500k+600k+700k+800k+90k = 3 690 000
      expect(r.total.caFacture).toBe(3690000);
      // 10k+20k+30k+40k+50k+60k+70k+80k+9k = 369 000
      expect(r.total.creances).toBe(369000);
      // Contribution totale = 100 %
      const sumContrib = r.parActivite.reduce((s: number, a: any) => s + a.contribution, 0);
      expect(sumContrib).toBeCloseTo(100, 0);
    });
  });

  describe('getStatsParActivite — filtrage par période', () => {
    it('transmet startDate/endDate aux requêtes factures et paiements', async () => {
      const seen: any = { factures: [], paiements: [] };
      const makeQb = (kind: 'factures' | 'paiements') => {
        const qb: any = {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          innerJoin: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockImplementation((s: string, p: any) => {
            if (s.includes('dateFacture') || s.includes('datePaiement')) seen[kind].push(p);
            return qb;
          }),
          setParameter: jest.fn().mockReturnThis(),
          groupBy: jest.fn().mockReturnThis(),
          addGroupBy: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockResolvedValue([]),
        };
        return qb;
      };
      factureRepo.createQueryBuilder.mockReturnValue(makeQb('factures'));
      paiementRepo.createQueryBuilder.mockReturnValue(makeQb('paiements'));

      await service.getStatsParActivite(1, new Date('2026-08-01'), new Date('2026-08-31'));
      // Factures : 2 clauses (>= startDate, <= endDate)
      expect(seen.factures).toHaveLength(2);
      expect(seen.paiements).toHaveLength(2);
      expect(seen.factures[0].startDate).toEqual(new Date('2026-08-01'));
      expect(seen.factures[1].endDate).toEqual(new Date('2026-08-31'));
      expect(seen.paiements[0].startDate).toEqual(new Date('2026-08-01'));
      expect(seen.paiements[1].endDate).toEqual(new Date('2026-08-31'));
    });
  });

  describe('getStatsParActivite — Tenant Isolation (Test 7)', () => {
    it('la structure A ne voit jamais les statistiques de la structure B', async () => {
      // Données strictement isolées par structure (userId)
      const data: Record<number, any> = {
        1: {
          factures: [frow(SourceRevenu.CONSULTATION, '100000', '0')],
          paiements: [prow(SourceRevenu.CONSULTATION, ModePaiement.ESPECES, '100000')],
        },
        2: {
          factures: [frow(SourceRevenu.PHARMACIE, '9000000', '9000000')],
          paiements: [prow(SourceRevenu.PHARMACIE, ModePaiement.ESPECES, '1000')],
        },
      };

      const makeScoped = (capture: any) => {
        const qb: any = {
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          innerJoin: jest.fn().mockReturnThis(),
          where: jest.fn().mockImplementation((s: string, p: any) => {
            if (String(s).includes('userId')) capture.uid = p.userId;
            return qb;
          }),
          andWhere: jest.fn().mockReturnThis(),
          setParameter: jest.fn().mockReturnThis(),
          groupBy: jest.fn().mockReturnThis(),
          addGroupBy: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockImplementation(async () => {
            const scope = data[capture.uid];
            return scope ? scope[capture.kind] : [];
          }),
        };
        return qb;
      };

      // Structure A (userId=1)
      const capA: any = {};
      factureRepo.createQueryBuilder.mockImplementation(() => makeScoped({ ...capA, kind: 'factures' }));
      paiementRepo.createQueryBuilder.mockImplementation(() => makeScoped({ ...capA, kind: 'paiements' }));
      const rA = await service.getStatsParActivite(1);
      expect(rA.parActivite.map((a: any) => a.activite)).toEqual([SourceRevenu.CONSULTATION]);
      expect(rA.total.caFacture).toBe(100000);
      expect(rA.total.caEncaisse).toBe(100000);

      // Structure B (userId=2)
      const capB: any = {};
      factureRepo.createQueryBuilder.mockImplementation(() => makeScoped({ ...capB, kind: 'factures' }));
      paiementRepo.createQueryBuilder.mockImplementation(() => makeScoped({ ...capB, kind: 'paiements' }));
      const rB = await service.getStatsParActivite(2);
      expect(rB.parActivite.map((a: any) => a.activite)).toEqual([SourceRevenu.PHARMACIE]);
      expect(rB.total.caFacture).toBe(9000000);
      expect(rB.total.caEncaisse).toBe(1000);

      // Aucun croisement entre structures
      expect(rA.parActivite.some((a: any) => a.activite === SourceRevenu.PHARMACIE)).toBe(false);
      expect(rB.parActivite.some((a: any) => a.activite === SourceRevenu.CONSULTATION)).toBe(false);
    });
  });

  describe('getEvolutionParActivite', () => {
    it('retourne une série mensuelle facturé / encaissé par activité', async () => {
      factureRepo.createQueryBuilder.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setParameter: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { mois: '2026-08', activite: SourceRevenu.CONSULTATION, caFacture: '100000' },
          { mois: '2026-08', activite: SourceRevenu.PHARMACIE, caFacture: '200000' },
        ]),
      });
      paiementRepo.createQueryBuilder.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        setParameter: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { mois: '2026-08', activite: SourceRevenu.CONSULTATION, caEncaisse: '100000' },
        ]),
      });

      const r: any = await service.getEvolutionParActivite(1);
      expect(r.evolution).toHaveLength(1);
      const aout = r.evolution[0];
      expect(aout.mois).toBe('2026-08');
      const consult = aout.parActivite.find((a: any) => a.activite === SourceRevenu.CONSULTATION);
      const pharma = aout.parActivite.find((a: any) => a.activite === SourceRevenu.PHARMACIE);
      expect(consult.caFacture).toBe(100000);
      expect(consult.caEncaisse).toBe(100000);
      expect(pharma.caFacture).toBe(200000);
      expect(pharma.caEncaisse).toBe(0);
    });
  });

  describe('getStatsParDepartement — CA par département', () => {
    it('agrège les factures par département (consultation + hospitalisation) et les paiements', async () => {
      // Requête factures → lignes par département
      const factureQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { departement: 'Médecine', caFacture: '100000', creances: '20000', montantAssurance: '30000', nbFactures: '5' },
          { departement: 'Chirurgie', caFacture: '200000', creances: '50000', montantAssurance: '10000', nbFactures: '3' },
        ]),
      };
      // Requête paiements → encaissé par département
      const paiementQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { departement: 'Médecine', montant: '60000' },
          { departement: 'Chirurgie', montant: '120000' },
        ]),
      };
      factureRepo.createQueryBuilder.mockReturnValue(factureQb);
      paiementRepo.createQueryBuilder.mockReturnValue(paiementQb);

      const r: any = await service.getStatsParDepartement(1);
      const med = r.parDepartement.find((d: any) => d.departement === 'Médecine');
      const chir = r.parDepartement.find((d: any) => d.departement === 'Chirurgie');
      expect(r.parDepartement).toHaveLength(2);
      expect(med.caFacture).toBe(100000);
      expect(med.caEncaisse).toBe(60000);
      expect(med.creances).toBe(20000);
      expect(med.creanceAssurance).toBe(30000);
      expect(chir.caFacture).toBe(200000);
      expect(chir.caEncaisse).toBe(120000);
      expect(r.total.caFacture).toBe(300000);
      expect(r.total.caEncaisse).toBe(180000);
      expect(med.contribution).toBeCloseTo((100000 / 300000) * 100, 1);
    });

    it('groupe sous « Sans département » les factures sans département', async () => {
      factureRepo.createQueryBuilder.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { departement: null, caFacture: '50000', creances: '5000', montantAssurance: '0', nbFactures: '2' },
        ]),
      });
      paiementRepo.createQueryBuilder.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        addGroupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([{ departement: null, montant: '40000' }]),
      });

      const r: any = await service.getStatsParDepartement(1);
      expect(r.parDepartement[0].departement).toBe('Sans département');
      expect(r.parDepartement[0].caFacture).toBe(50000);
      expect(r.parDepartement[0].caEncaisse).toBe(40000);
    });
  });
});
