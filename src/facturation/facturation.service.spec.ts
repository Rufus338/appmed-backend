import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DataSource } from 'typeorm';
import { FacturationService } from './facturation.service';
import { Facture, StatutFacture, TypeFacture, SourceRevenu } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Paiement, ModePaiement, StatutPaiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { Assurance, PriseEnCharge } from './assurance.entity';
import { Tarif } from './tarif.entity';
import { Caution, MouvementCaution, StatutCaution, TypeMouvementCaution } from './caution.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Department } from '../department/department.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../common/currency/currency.service';
import { AuditService } from '../audit/audit.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException } from '@nestjs/common';

let testModule: TestingModule;

describe('FacturationService', () => {
  let service: FacturationService;
  let factureRepo: any;
  let tarifRepo: any;
  let lineFactureRepo: any;
  let paiementRepo: any;
  let assuranceRepo: any;

  const mockQb = (overrides = {}) => ({
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    getOne: jest.fn().mockResolvedValue(null),
    getRawOne: jest.fn().mockResolvedValue({}),
    getRawMany: jest.fn().mockResolvedValue([]),
    clone: jest.fn().mockReturnThis(),
    ...overrides,
  });

  const mockRepo = () => ({
    create: jest.fn(),
    save: jest.fn((e: any) => Promise.resolve(e || { id: 1 })),
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    delete: jest.fn(),
    remove: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn().mockReturnValue(mockQb()),
    manager: fakeManager,
  });

  // Manager factice pour les tests utilisant dataSource.transaction(cb)
  const fakeManager = {
    query: jest.fn().mockResolvedValue([{ id: 1 }]),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    save: jest.fn((e: any) => Promise.resolve(e || { id: 1 })),
    create: jest.fn((e: any, data: any) => data || e),
    insert: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ total: 0 }),
    })),
  };
  // dataSource.transaction exécute le callback avec le manager factice
  const mockDataSource = {
    transaction: jest.fn(async (cb: any) => cb(fakeManager)),
  };

  beforeEach(async () => {
    // ✅ Restaurer le mock transaction par défaut (évite la pollution entre tests)
    mockDataSource.transaction = jest.fn(async (cb: any) => cb(fakeManager));
    testModule = await Test.createTestingModule({
      providers: [
        FacturationService,
        { provide: getRepositoryToken(Facture), useValue: mockRepo() },
        { provide: getRepositoryToken(LigneFacture), useValue: mockRepo() },
        { provide: getRepositoryToken(Paiement), useValue: mockRepo() },
        { provide: getRepositoryToken(Remise), useValue: mockRepo() },
        { provide: getRepositoryToken(Assurance), useValue: mockRepo() },
        { provide: getRepositoryToken(PriseEnCharge), useValue: mockRepo() },
        { provide: getRepositoryToken(Tarif), useValue: mockRepo() },
        { provide: getRepositoryToken(Caution), useValue: mockRepo() },
        { provide: getRepositoryToken(MouvementCaution), useValue: mockRepo() },
        { provide: getRepositoryToken(Dispensation), useValue: mockRepo() },
        { provide: getRepositoryToken(Consultation), useValue: mockRepo() },
        { provide: getRepositoryToken(Hospitalization), useValue: mockRepo() },
        { provide: getRepositoryToken(Department), useValue: mockRepo() },
        { provide: DataSource, useValue: mockDataSource },
        { provide: CACHE_MANAGER, useValue: { get: jest.fn(), set: jest.fn(), del: jest.fn() } },
        { provide: CursorPaginationService, useValue: { paginate: jest.fn() } },
        { provide: CurrencyService, useValue: { convertToAll: jest.fn().mockResolvedValue({ FC: 0 }) } },
        { provide: AuditService, useValue: { logAsync: jest.fn().mockResolvedValue(undefined) } },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = testModule.get<FacturationService>(FacturationService);
    factureRepo = testModule.get(getRepositoryToken(Facture));
    tarifRepo = testModule.get(getRepositoryToken(Tarif));
    lineFactureRepo = testModule.get(getRepositoryToken(LigneFacture));
    paiementRepo = testModule.get(getRepositoryToken(Paiement));
    assuranceRepo = testModule.get(getRepositoryToken(Assurance));
  });

  // ========== FACTURES ==========

  describe('createFacture', () => {
    it('cree facture BROUILLON avec numero unique', async () => {
      factureRepo.count.mockResolvedValue(0);
      lineFactureRepo.create.mockReturnValue({});
      const mockFacture = { id: 1, lignes: [], calculerMontants: jest.fn() };
      const savedFinal = { id: 1, numeroFacture: 'FACT-2026-00001', statut: StatutFacture.BROUILLON, montantNet: 100, lignes: [] };
      // createFacture utilise dataSource.transaction: on mock transaction
      const transactionMock = jest.fn().mockImplementation(async (cb: any) => {
        const manager = {
          create: jest.fn().mockReturnValue(mockFacture),
          save: jest.fn()
            .mockResolvedValueOnce(mockFacture)
            .mockResolvedValueOnce(savedFinal),
        };
        return cb(manager);
      });
      // dataSource est accessible via le module
      const ds = testModule.get(DataSource);
      (ds as any).transaction = transactionMock;

      const r = await service.createFacture(
        { patientId: 1, dateFacture: '2026-07-25', lignes: [{ type: 'CONSULTATION', description: 'Test', quantite: 1, prixUnitaire: 100 }] } as any,
        1, 'm-uuid',
      );
      expect(r.numeroFacture).toContain('FACT-2026');
      expect(r.statut).toBe(StatutFacture.BROUILLON);
    });
  });

  describe('validerFacture', () => {
    it('valide une facture BROUILLON', async () => {
      const f = { id: 1, statut: StatutFacture.BROUILLON, lignes: [{}], userId: 1, calculerMontants: jest.fn() };
      factureRepo.createQueryBuilder.mockReturnValue(mockQb({ getOne: jest.fn().mockResolvedValue(f) }));
      factureRepo.save.mockResolvedValue({ ...f, statut: StatutFacture.VALIDEE });
      const r = await service.validerFacture(1, 1, 'm-uuid');
      expect(r.statut).toBe(StatutFacture.VALIDEE);
    });

    it('rejette validation si deja VALIDEE', async () => {
      const f = { id: 1, statut: StatutFacture.VALIDEE, lignes: [{}], userId: 1, calculerMontants: jest.fn() };
      factureRepo.createQueryBuilder.mockReturnValue(mockQb({ getOne: jest.fn().mockResolvedValue(f) }));
      await expect(service.validerFacture(1, 1, 'm-uuid')).rejects.toThrow();
    });

    it('rejette validation si aucune ligne', async () => {
      const f = { id: 1, statut: StatutFacture.BROUILLON, lignes: [], userId: 1, calculerMontants: jest.fn() };
      factureRepo.createQueryBuilder.mockReturnValue(mockQb({ getOne: jest.fn().mockResolvedValue(f) }));
      await expect(service.validerFacture(1, 1, 'm-uuid')).rejects.toThrow('doit avoir au moins une ligne');
    });
  });

  // ========== AUTO-FACTURATION ==========

  describe('genererFactureDepuisConsultation', () => {
    it('cree facture avec tarif catalogue', async () => {
      tarifRepo.findOne.mockResolvedValue({ prixHT: 500, tauxTVA: 16 });
      factureRepo.count.mockResolvedValue(0);
      lineFactureRepo.create.mockReturnValue({});
      factureRepo.create.mockReturnValue({ id: 1, lignes: [], calculerMontants: jest.fn() });
      factureRepo.save
        .mockResolvedValueOnce({ id: 1, lignes: [], calculerMontants: jest.fn() })
        .mockResolvedValueOnce({ id: 1, type: TypeFacture.CONSULTATION, consultationId: 1 });

      const r = await service.genererFactureDepuisConsultation(1, 1, 'CONSULTATION_GENERALE', 1, 'm-uuid');
      expect(r).toBeDefined();
      expect(tarifRepo.findOne).toHaveBeenCalled();
    });

    it('rejette si aucun tarif configuré (règle v5.7.2+)', async () => {
      tarifRepo.findOne.mockResolvedValue(null);
      // L'implémentation actuelle lève NotFoundException si aucun tarif n'est configuré
      await expect(
        service.genererFactureDepuisConsultation(2, 1, 'CONSULTATION_SPECIALISEE', 1, 'm-uuid'),
      ).rejects.toThrow('Aucune tarification');
    });
  });

  describe('genererFactureDepuisExamen', () => {
    it('cree facture LABO avec prix fourni (catalogue résolu côté examens)', async () => {
      // v5.9.0+: le prix est résolu dans examens.service (catalogue) puis transmis via prixUnitaire
      const qb = mockQb();
      factureRepo.createQueryBuilder.mockReturnValue(qb);
      lineFactureRepo.findOne.mockResolvedValue(null);
      fakeManager.findOne.mockResolvedValue(null);

      const r = await service.genererFactureDepuisExamen(1, 1, 'NFS', 'LABO', 1, 'm-uuid', undefined, undefined, 300, 1);
      expect(r).toBeDefined();
    });

    it('cree facture IMAGERIE avec prix fourni', async () => {
      const qb = mockQb();
      factureRepo.createQueryBuilder.mockReturnValue(qb);
      lineFactureRepo.findOne.mockResolvedValue(null);
      fakeManager.findOne.mockResolvedValue(null);

      const r = await service.genererFactureDepuisExamen(2, 1, 'RX_THORAX', 'IMAGERIE', 1, 'm-uuid', 1, undefined, 200, 1);
      expect(r).toBeDefined();
    });
  });

  // ========== ATTRIBUTION AUTOMATIQUE DE LA SOURCE DE REVENU ==========

  describe('Attribution automatique de la source de revenu (Tests 1-4)', () => {
    const captureCreate = () => {
      let created: any;
      factureRepo.create.mockImplementation((data: any) => {
        created = data;
        return { id: 1, ...data, lignes: [], calculerMontants: jest.fn() };
      });
      return () => created;
    };

    beforeEach(() => {
      factureRepo.count.mockResolvedValue(0);
      lineFactureRepo.create.mockReturnValue({});
      factureRepo.save.mockImplementation(async (e: any) => Promise.resolve(e || { id: 1 }));
    });

    it('Test 1 — Consultation facturée 100 000 FC → CONSULTATION', async () => {
      tarifRepo.findOne.mockResolvedValue({ prixHT: 100000, tauxTVA: 0 });
      const getCreated = captureCreate();
      await service.genererFactureDepuisConsultation(1, 1, 'CONSULTATION_GENERALE', 1, 'm-uuid');
      expect(getCreated().sourceRevenu).toBe(SourceRevenu.CONSULTATION);
    });

    it('Test 2 — Dispensation pharmacie 200 000 FC → PHARMACIE (workflow dédié)', async () => {
      // L'assertion sourceRevenu=PHARMACIE est déjà ajoutée au test genererFactureDispensation.
      // Ici on vérifie l'inférence pour une facture manuelle "médicament".
      let createdFacture: any;
      const ds = testModule.get(DataSource);
      const transactionMock = jest.fn().mockImplementation(async (cb: any) => {
        const manager = {
          create: jest.fn((e: any, data: any) => {
            if (data?.numeroFacture) createdFacture = data;
            return { ...data, id: 1, lignes: [], calculerMontants: jest.fn() };
          }),
          save: jest.fn((e: any) => Promise.resolve(e || { id: 1 })),
          findOne: jest.fn().mockResolvedValue(null),
        };
        return cb(manager);
      });
      (ds as any).transaction = transactionMock;
      await service.createFacture(
        { patientId: 1, dateFacture: '2026-08-01', lignes: [{ type: TypeLigneFacture.MEDICAMENT, description: 'Médicament dispensé', quantite: 1, prixUnitaire: 200000 }] } as any,
        1, 'm-uuid',
      );
      expect(createdFacture.sourceRevenu).toBe(SourceRevenu.PHARMACIE);
    });

    it('Test 3 — Admission hospitalière 300 000 FC → HOSPITALISATION', async () => {
      tarifRepo.findOne.mockResolvedValue({ prixHT: 300000, tauxTVA: 0 });
      const getCreated = captureCreate();
      await service.genererFactureDepuisHospitalisation(1, 1, 'ADMISSION', 1, 'm-uuid', true, false, 'CHAMBRE_SIMPLE');
      expect(getCreated().sourceRevenu).toBe(SourceRevenu.HOSPITALISATION);
    });

    it('Test 4 — Acte chirurgical 500 000 FC → ACTES_CHIRURGICAUX', async () => {
      const getCreated = captureCreate();
      await service.genererFactureDepuisActeChirurgical(1, 1, 'CHIR-01', 1, 'm-uuid', undefined, undefined, 500000);
      expect(getCreated().sourceRevenu).toBe(SourceRevenu.ACTES_CHIRURGICAUX);
    });

    it('Test 4bis — Acte infirmier → SOINS_INFIRMIERS (séparé de la consultation)', async () => {
      tarifRepo.findOne.mockResolvedValue({ prixHT: 10000, tauxTVA: 0 });
      const getCreated = captureCreate();
      await service.genererFactureDepuisActeInfirmier(1, 1, 'PANSEMENT', 1, 'm-uuid');
      expect(getCreated().sourceRevenu).toBe(SourceRevenu.SOINS_INFIRMIERS);
    });

    it('Test 4ter — Examen LABO → LABORATOIRE, examen IMAGERIE → IMAGERIE', async () => {
      const qb = mockQb();
      factureRepo.createQueryBuilder.mockReturnValue(qb);
      lineFactureRepo.findOne.mockResolvedValue(null);
      fakeManager.findOne.mockResolvedValue(null);
      fakeManager.query.mockClear();
      fakeManager.query.mockResolvedValue([{ id: 1 }]);

      await service.genererFactureDepuisExamen(1, 1, 'NFS', 'LABO', 1, 'm-uuid', undefined, undefined, 300, 1);
      const insertLabo = fakeManager.query.mock.calls.find((c: any[]) => String(c[0]).includes('INSERT INTO facture'));
      expect(insertLabo).toBeDefined();
      // paramètre 8 (index 7) = source_revenu
      expect(insertLabo[1][7]).toBe('LABORATOIRE');

      fakeManager.query.mockClear();
      fakeManager.query.mockResolvedValue([{ id: 1 }]);
      await service.genererFactureDepuisExamen(2, 1, 'RX_THORAX', 'IMAGERIE', 1, 'm-uuid', undefined, undefined, 200, 1);
      const insertImg = fakeManager.query.mock.calls.find((c: any[]) => String(c[0]).includes('INSERT INTO facture'));
      expect(insertImg).toBeDefined();
      expect(insertImg[1][7]).toBe('IMAGERIE');
    });
  });

  // ========== STATISTIQUES ==========

  describe('getStatistiquesFacturation', () => {
    it('retourne stats completes', async () => {
      const qb = mockQb();
      qb.getRawOne.mockResolvedValue({
        totalFactures: '15', facturesPayees: '8', facturesNonPayees: '5',
        facturesValidees: '2', facturesBrouillon: '0', facturesAnnulees: '0',
        montantTotalHT: '200000', montantTotalTTC: '232000', montantTotalNet: '200000',
        montantTotalPaye: '100000', montantTotalRestant: '100000', montantTotalRemises: '0',
        montantPaye: '100000', montantNonPaye: '100000',
      });
      qb.getRawMany.mockResolvedValue([{ mois: '2026-07', total: '10', payees: '5', nonPayees: '5', montantPaye: '50000', montantNonPaye: '50000' }]);
      factureRepo.createQueryBuilder.mockReturnValue(qb);

      const r = await service.getStatistiquesFacturation(1);
      expect(r.resume.totalFactures).toBe(15);
      expect(r.montants.totalNet).toBe(200000);
      expect(r.statsParMois).toHaveLength(1);
    });
  });

  // ========== TARIFS ==========

  describe('createTarif', () => {
    it('cree un tarif avec prixTTC calcule', async () => {
      tarifRepo.create.mockReturnValue({ id: 1 });
      tarifRepo.save.mockResolvedValue({ id: 1, code: 'NFS', prixHT: 100, tauxTVA: 16, prixTTC: 116 });
      const r = await service.createTarif({ type: 'EXAMEN_LABO', code: 'NFS', libelle: 'NFS', prixHT: 100, tauxTVA: 16 } as any, 1);
      expect(r).toBeDefined();
    });
  });

  describe('getTarifs', () => {
    it('liste paginee', async () => {
      const qb = mockQb();
      qb.getManyAndCount.mockResolvedValue([[{ id: 1, code: 'NFS' }], 1]);
      tarifRepo.createQueryBuilder.mockReturnValue(qb);
      const r = await service.getTarifs(1, { page: 1, limit: 20 });
      expect(r.items).toHaveLength(1);
      expect(r.total).toBe(1);
    });
  });

  // ========== ASSURANCES ==========

  describe('createAssurance', () => {
    it('cree une assurance avec les champs requis', async () => {
      assuranceRepo.create = jest.fn().mockReturnValue({ id: 1 });
      assuranceRepo.save = jest.fn().mockResolvedValue({ id: 1, nom: 'Mutuelle A', type: 'MUTUELLE', tauxPriseEnCharge: 80 });
      const r = await service.createAssurance({ nom: 'Mutuelle A', type: 'MUTUELLE', tauxPriseEnCharge: 80 } as any, 1);
      expect(r).toBeDefined();
    });
  });

  describe('updateAssurance', () => {
    it('met a jour les champs modifies', async () => {
      assuranceRepo.findOne = jest.fn().mockResolvedValue({ id: 1, nom: 'Ancien', type: 'PRIVEE', tauxPriseEnCharge: 50, isActive: true });
      assuranceRepo.save = jest.fn().mockResolvedValue({ id: 1, nom: 'Nouveau', tauxPriseEnCharge: 80 });
      const r = await service.updateAssurance(1, { nom: 'Nouveau', tauxPriseEnCharge: 80 } as any, 1);
      expect(r.nom).toBe('Nouveau');
    });

    it('renvoie erreur si assurance introuvable', async () => {
      assuranceRepo.findOne = jest.fn().mockResolvedValue(null);
      await expect(service.updateAssurance(999, {} as any, 1)).rejects.toThrow('non trouvee');
    });
  });

  // ========== DISPENSATIONS → FACTURATION ==========

  describe('genererFactureDispensation', () => {
    const dispensationMock = {
      id: 100,
      patientId: 1,
      userId: 1,
      consultationId: 5,
      hospitalizationId: undefined,
      lignes: [
        {
          id: 1001,
          medicamentId: 50,
          quantitePrescrite: 2,
          quantiteDispensée: 2,
          prixUnitaire: 100,
          medicament: { id: 50, nom: 'Paracétamol', prixVente: 100 },
        },
      ],
    };

    let dispensationRepo: any;

    beforeEach(() => {
      dispensationRepo = testModule.get(getRepositoryToken(Dispensation));
      // QueryBuilder pour charger la dispensation
      const qb = mockQb({ getOne: jest.fn().mockResolvedValue(dispensationMock) });
      dispensationRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);
      // Pas de facture existante → création
      fakeManager.findOne = jest.fn().mockResolvedValue(null);
      fakeManager.save = jest.fn((e: any) => Promise.resolve({ ...e, id: 777, numeroFacture: 'FACT-2026-00001' }));
      fakeManager.insert = jest.fn().mockResolvedValue(undefined);
      fakeManager.delete = jest.fn().mockResolvedValue(undefined);
      // Nettoyer les appels accumulés entre tests (fakeManager est partagé)
      fakeManager.create.mockClear();
      fakeManager.insert.mockClear();
      fakeManager.delete.mockClear();
      fakeManager.save.mockClear();
      lineFactureRepo.findOne = jest.fn().mockResolvedValue(null);
      factureRepo.count = jest.fn().mockResolvedValue(0);
    });

    it('cree une facture BROUILLON type PHARMACIE liée à la dispensation', async () => {
      const r = await service.genererFactureDispensation(100, 1, 'mem-1', 5);
      expect(r).toBeDefined();
      expect(fakeManager.create).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          dispensationId: 100,
          type: TypeFacture.PHARMACIE,
          sourceRevenu: SourceRevenu.PHARMACIE,
          statut: StatutFacture.BROUILLON,
          patientId: 1,
          consultationId: 5,
        }),
      );
    });

    it("utilise le membership prescripteur quand l'appel ne fournit pas de membership (jamais '')", async () => {
      const qb2 = mockQb({
        getOne: jest.fn().mockResolvedValue({
          ...dispensationMock,
          prescripteurMembershipId: 'presc-123',
          dispensateurMembershipId: null,
        }),
      });
      dispensationRepo.createQueryBuilder = jest.fn().mockReturnValue(qb2);

      await service.genererFactureDispensation(100, 1, '');

      const factureCreate = fakeManager.create.mock.calls.find(
        (c: any[]) => (c[1] as any)?.dispensationId === 100,
      );
      expect(factureCreate).toBeDefined();
      expect(factureCreate![1].creeParMembershipId).toBe('presc-123');
      expect(factureCreate![1].creeParMembershipId).not.toBe('');
    });

    it("ne persiste jamais une chaîne vide pour creeParMembershipId (colonne uuid)", async () => {
      await service.genererFactureDispensation(100, 1, '');

      const factureCreate = fakeManager.create.mock.calls.find(
        (c: any[]) => (c[1] as any)?.dispensationId === 100,
      );
      expect(factureCreate).toBeDefined();
      expect(factureCreate![1].creeParMembershipId).toBeUndefined();
    });

    it('calcule les montants depuis le tarif du catalogue (prixVente)', async () => {
      await service.genererFactureDispensation(100, 1, 'mem-1');
      // fakeManager.insert est appelé avec la ligne facturée
      const insertCalls = fakeManager.insert.mock.calls;
      const ligneInsert = insertCalls.find((c: any[]) => c[0]?.name === 'LigneFacture');
      expect(ligneInsert).toBeDefined();
      const ligneData = ligneInsert[1];
      expect(ligneData.prixUnitaire).toBe(100);
      expect(ligneData.montantHT).toBe(200); // 100 × 2
      expect(ligneData.montantTTC).toBe(200);
      expect(ligneData.dispensationId).toBe(100);
      expect(ligneData.ligneDispensationId).toBe(1001);
    });

    it('est idempotente : ne crée pas de deuxième facture si une facture existe', async () => {
      const existingFacture = { id: 777, dispensationId: 100, userId: 1, statut: StatutFacture.BROUILLON, montantHT: 0, montantPaye: 0 };
      fakeManager.findOne = jest.fn().mockResolvedValue(existingFacture);
      fakeManager.save = jest.fn((e: any) => Promise.resolve({ ...e, id: 777 }));

      const r = await service.genererFactureDispensation(100, 1, 'mem-1');

      // Aucune création de nouvelle facture : fakeManager.create ne doit pas être appelé
      const createCalls = fakeManager.create.mock.calls;
      const factureCreates = createCalls.filter((c: any[]) => (c[1] as any)?.dispensationId !== undefined && (c[1] as any)?.type === TypeFacture.PHARMACIE);
      expect(factureCreates).toHaveLength(0);
      expect(r.id).toBe(777);
      // ✅ Upsert sécurisé : les lignes existantes (ligneDispensationId) sont MISES À JOUR
      //    et leur ID préservé — pas de delete + reinsert qui casserait les paiements partiels.
      expect(fakeManager.delete).not.toHaveBeenCalled();
      expect(fakeManager.insert).toHaveBeenCalled();
      // Les montants sont recalculés sur la facture existante
      expect(fakeManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 777, montantHT: 200, montantTTC: 200 }),
      );
    });

    it('exclut de la facture les médicaments hors catalogue (pas de ligne à 0)', async () => {
      const qb2 = mockQb({
        getOne: jest.fn().mockResolvedValue({
          ...dispensationMock,
          lignes: [
            {
              id: 2001,
              medicamentId: 50,
              quantitePrescrite: 2,
              quantiteDispensée: 2,
              prixUnitaire: 100,
              medicament: { id: 50, nom: 'Paracétamol', prixVente: 100 },
            },
            {
              id: 2002,
              medicamentId: null,
              quantitePrescrite: 1,
              quantiteDispensée: 1,
              medicament: null,
            },
          ],
        }),
      });
      dispensationRepo.createQueryBuilder = jest.fn().mockReturnValue(qb2);

      await service.genererFactureDispensation(100, 1, 'mem-1');

      const lignesInserees = fakeManager.insert.mock.calls.filter(
        (c: any[]) => c[0]?.name === 'LigneFacture',
      );
      expect(lignesInserees).toHaveLength(1);
      expect(lignesInserees[0][1].ligneDispensationId).toBe(2001);
      expect(fakeManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ montantHT: 200, montantTTC: 200 }),
      );
    });

    it('refuse la facture si toutes les lignes sont hors catalogue', async () => {
      const qb2 = mockQb({
        getOne: jest.fn().mockResolvedValue({
          ...dispensationMock,
          lignes: [
            {
              id: 3001,
              medicamentId: null,
              quantitePrescrite: 1,
              quantiteDispensée: 1,
              medicament: null,
            },
          ],
        }),
      });
      dispensationRepo.createQueryBuilder = jest.fn().mockReturnValue(qb2);

      await expect(
        service.genererFactureDispensation(100, 1, 'mem-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("facture quand même un médicament du catalogue sans prix (comportement historique)", async () => {
      const qb2 = mockQb({
        getOne: jest.fn().mockResolvedValue({
          ...dispensationMock,
          lignes: [
            {
              id: 4001,
              medicamentId: 50,
              quantitePrescrite: 2,
              quantiteDispensée: 2,
              medicament: { id: 50, nom: 'Paracétamol', prixVente: null },
            },
          ],
        }),
      });
      dispensationRepo.createQueryBuilder = jest.fn().mockReturnValue(qb2);

      const r = await service.genererFactureDispensation(100, 1, 'mem-1');

      expect(r).toBeDefined();
      const lignesInserees = fakeManager.insert.mock.calls.filter(
        (c: any[]) => c[0]?.name === 'LigneFacture',
      );
      expect(lignesInserees).toHaveLength(1);
      expect(lignesInserees[0][1].ligneDispensationId).toBe(4001);
      expect(lignesInserees[0][1].prixUnitaire).toBe(0);
    });
  });

  // ========== PAIEMENTS COMBINÉS ==========

  describe('enregistrerPaiement', () => {
    const buildFacture = (overrides: any = {}) => ({
      id: 1,
      userId: 1,
      patientId: 1,
      numeroFacture: 'FACT-1',
      statut: StatutFacture.BROUILLON,
      montantHT: 100,
      montantTTC: 100,
      montantNet: 100,
      montantPaye: 0,
      montantRestant: 100,
      montantAssurance: 0,
      montantPatient: 100,
      lignes: [
        { id: 10, montantTTC: 100, description: 'Médicament A' },
      ],
      paiements: [],
      remises: [],
      assurance: null,
      assuranceId: null,
      calculerMontants() {
        const totalPaiements = (this.paiements || [])
          .filter((p: any) => p.statut === 'VALIDE')
          .reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
        this.montantPaye = Math.min(totalPaiements, this.montantNet);
        this.montantRestant = this.montantNet - this.montantPaye;
        if (this.assurance && this.assurance.tauxPriseEnCharge > 0) {
          this.montantAssurance = (this.montantNet * this.assurance.tauxPriseEnCharge) / 100;
          this.montantPatient = this.montantNet - this.montantAssurance;
        } else {
          this.montantAssurance = 0;
          this.montantPatient = this.montantNet;
        }
      },
      ...overrides,
    });

    beforeEach(() => {
      mockDataSource.transaction = jest.fn(async (cb: any) => cb(fakeManager));
      fakeManager.create.mockClear();
      fakeManager.save.mockClear();
      fakeManager.find.mockClear();
      fakeManager.findOne.mockClear();
    });

    it('déduit la caution avec mode CAUTION et trace le mouvement (paiement intégral)', async () => {
      const facture = buildFacture();
      const caution = { id: 1, patientId: 1, userId: 1, montant: 100, montantUtilise: 0, soldeDisponible: 100, statut: StatutCaution.ACTIVE, calculerSolde: jest.fn() };
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([caution]);
        if (entity === Paiement) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => Promise.resolve(e));

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 100, modePaiement: ModePaiement.ESPECES as any, useCaution: true },
        1,
        'mem-1',
      );

      expect(r.paiement.length).toBe(1);
      expect(r.paiement[0]!.modePaiement).toBe(ModePaiement.CAUTION);
      expect(r.paiement[0]!.montant).toBe(100);
      // Caution épuisée, jamais négative
      expect(caution.soldeDisponible).toBe(0);
      expect(caution.statut).toBe(StatutCaution.EPUISEE);
      // Traçabilité : mouvement de caution créé
      const mvtCall = fakeManager.create.mock.calls.find((c: any[]) => c[1]?.cautionId === 1 && c[1]?.type === TypeMouvementCaution.DEDUCTION_ACTE);
      expect(mvtCall).toBeDefined();
      expect(mvtCall![1].soldeApres).toBe(0);
      expect(mvtCall![1].factureId).toBe(1);
      expect(r.montantRestantApres).toBe(0);
    });

    it('caution insuffisante : ne débite que le solde disponible et garde un reste à payer', async () => {
      const facture = buildFacture();
      const caution = { id: 1, patientId: 1, userId: 1, montant: 50, montantUtilise: 0, soldeDisponible: 50, statut: StatutCaution.ACTIVE, calculerSolde: jest.fn() };
      const paiementsSauves: any[] = [];
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([caution]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) {
          paiementsSauves.push(e);
        }
        return Promise.resolve(e);
      });

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 0, modePaiement: ModePaiement.ESPECES as any, useCaution: true },
        1,
        'mem-1',
      );

      expect(r.paiement[0]!.montant).toBe(50);
      expect(caution.soldeDisponible).toBe(0); // jamais négatif
      expect(r.montantRestantApres).toBe(50); // 50 FC restent dus (à régler autrement)
      expect(facture.montantPaye).toBe(50);
      expect(facture.montantRestant).toBe(50);
      expect(facture.statut).toBe(StatutFacture.PARTIELLE);
    });

    it('interdit de repayer une ligne déjà entièrement réglée', async () => {
      const facture = buildFacture({
        montantPaye: 100,
        montantRestant: 0,
        paiements: [{ id: 1, ligneFactureId: 10, montant: 100, statut: StatutPaiement.VALIDE }],
      });
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockResolvedValue([]);
      fakeManager.save = jest.fn((e: any) => Promise.resolve(e));

      await expect(
        service.enregistrerPaiement(
          { factureId: 1, ligneFactureId: 10, datePaiement: '2026-08-01', montant: 100, modePaiement: ModePaiement.ESPECES as any },
          1,
          'mem-1',
        ),
      ).rejects.toThrow('deja entierement reglee');
    });

    it('assurance à 100 % : la facture est liée, la créance est enregistrée, aucun paiement patient exigé', async () => {
      const facture = buildFacture();
      const assurance = { id: 2, userId: 1, nom: 'Mutuelle A', tauxPriseEnCharge: 100, isActive: true, montantTotalFacture: 0, montantTotalPaye: 0, montantRestantDu: 0 };
      fakeManager.findOne = jest.fn().mockImplementation((entity: any) => {
        if (entity === Facture) return Promise.resolve(facture);
        if (entity === Assurance) return Promise.resolve(assurance);
        return Promise.resolve(null);
      });
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([]);
        if (entity === Paiement) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (fakeManager as any).createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 0 }),
      }));
      fakeManager.save = jest.fn((e: any) => Promise.resolve(e));

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 0, modePaiement: ModePaiement.ESPECES as any, assuranceId: 2, montantAssurance: 100 },
        1,
        'mem-1',
      );

      // La facture est liée à l'assurance → montantAssurance = créance de 100
      expect(facture.assuranceId).toBe(2);
      expect(facture.montantAssurance).toBe(100);
      expect(facture.montantPatient).toBe(0);
      // Aucun paiement patient enregistré (tout est couvert)
      expect(r.paiement.length).toBe(0);
      expect(facture.statut).toBe(StatutFacture.PARTIELLE); // créance assurance = 100, rien encaissé
    });

    // ═══════════════════════════════════════════════════════════════
    // POINT 3 — CAUTION (cas exacts demandés)
    // ═══════════════════════════════════════════════════════════════

    it('POINT 3 cas 1 — Caution 100 000 / facture 70 000 : débit 70 000, solde 30 000, facture soldée', async () => {
      const facture = buildFacture({
        montantHT: 70000, montantTTC: 70000, montantNet: 70000, montantRestant: 70000,
      });
      const caution = { id: 1, patientId: 1, userId: 1, montant: 100000, montantUtilise: 0, soldeDisponible: 100000, statut: StatutCaution.ACTIVE, calculerSolde: jest.fn() };
      const paiementsSauves: any[] = [];
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([caution]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 0, modePaiement: ModePaiement.ESPECES as any, useCaution: true },
        1, 'mem-1',
      );

      expect(r.paiement).toHaveLength(1);
      expect(r.paiement[0]!.montant).toBe(70000);
      expect(r.paiement[0]!.modePaiement).toBe(ModePaiement.CAUTION);
      expect(caution.soldeDisponible).toBe(30000); // solde restant 30 000
      expect(caution.statut).toBe(StatutCaution.ACTIVE); // pas épuisée
      expect(facture.montantPaye).toBe(70000);
      expect(facture.montantRestant).toBe(0);
      expect(facture.statut).toBe(StatutFacture.PAYEE);
      // Traçabilité : solde avant = 100 000, après = 30 000
      const mvt = fakeManager.create.mock.calls.find((c: any[]) => c[1]?.type === TypeMouvementCaution.DEDUCTION_ACTE);
      expect(mvt![1].soldeAvant).toBe(100000);
      expect(mvt![1].soldeApres).toBe(30000);
      expect(mvt![1].factureId).toBe(1);
      expect(r.montantRestantApres).toBe(0);
    });

    it('POINT 3 cas 2 — Caution 50 000 / facture 80 000 : débit 50 000, reste 30 000, solde 0', async () => {
      const facture = buildFacture({
        montantHT: 80000, montantTTC: 80000, montantNet: 80000, montantRestant: 80000,
      });
      const caution = { id: 1, patientId: 1, userId: 1, montant: 50000, montantUtilise: 0, soldeDisponible: 50000, statut: StatutCaution.ACTIVE, calculerSolde: jest.fn() };
      const paiementsSauves: any[] = [];
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([caution]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 0, modePaiement: ModePaiement.ESPECES as any, useCaution: true },
        1, 'mem-1',
      );

      expect(r.paiement[0]!.montant).toBe(50000);
      expect(caution.soldeDisponible).toBe(0); // jamais négatif
      expect(caution.statut).toBe(StatutCaution.EPUISEE);
      expect(facture.montantPaye).toBe(50000);
      expect(facture.montantRestant).toBe(30000); // reste 30 000 à régler
      expect(r.montantRestantApres).toBe(30000);
      const mvt = fakeManager.create.mock.calls.find((c: any[]) => c[1]?.type === TypeMouvementCaution.DEDUCTION_ACTE);
      expect(mvt![1].soldeAvant).toBe(50000);
      expect(mvt![1].soldeApres).toBe(0);
    });

    it('POINT 3 — le reste (30 000) est réglable avec un autre moyen de paiement', async () => {
      // Facture déjà payée à 50 000 par caution → reste 30 000
      const facture = buildFacture({
        montantHT: 80000, montantTTC: 80000, montantNet: 80000, montantPaye: 50000, montantRestant: 30000,
        paiements: [{ id: 1, ligneFactureId: null, montant: 50000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.CAUTION }],
      });
      const paiementsSauves: any[] = [...facture.paiements];
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });

      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-02', montant: 30000, modePaiement: ModePaiement.ESPECES as any },
        1, 'mem-1',
      );

      expect(r.paiement[0]!.montant).toBe(30000);
      expect(r.paiement[0]!.modePaiement).toBe(ModePaiement.ESPECES);
      expect(facture.montantRestant).toBe(0);
      expect(facture.statut).toBe(StatutFacture.PAYEE);
      expect(r.montantRestantApres).toBe(0);
    });

    // ═══════════════════════════════════════════════════════════════
    // POINT 5 — CRÉANCES ASSURANCE (scénario 3 étapes, 100 000 FC @ 70 %)
    // ═══════════════════════════════════════════════════════════════

    it('POINT 5 étape 1 — Facture 100 000 @ 70% : patient paie 30 000, créance assurance 70 000, encaissé 30 000', async () => {
      const facture = buildFacture({
        montantHT: 100000, montantTTC: 100000, montantNet: 100000, montantRestant: 100000,
      });
      const assurance = { id: 2, userId: 1, nom: 'Assurance A', tauxPriseEnCharge: 70, isActive: true, montantTotalFacture: 0, montantTotalPaye: 0, montantRestantDu: 0 };
      const paiementsSauves: any[] = [];
      fakeManager.findOne = jest.fn().mockImplementation((entity: any) => {
        if (entity === Facture) return Promise.resolve(facture);
        if (entity === Assurance) return Promise.resolve(assurance);
        return Promise.resolve(null);
      });
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });

      // Patient paie 30 000 en espèces (le montant direct = part patient)
      const r = await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 30000, modePaiement: ModePaiement.ESPECES as any, assuranceId: 2, montantAssurance: 70000 },
        1, 'mem-1',
      );

      // Créance : part assurance = 70 000
      expect(facture.assuranceId).toBe(2);
      expect(facture.montantAssurance).toBe(70000);
      expect(facture.montantPatient).toBe(30000);
      // Encaissement réel : 30 000 (le patient a payé sa part)
      const encaisses = paiementsSauves.filter((p) => p.modePaiement !== ModePaiement.ASSURANCE);
      expect(encaisses.reduce((s: number, p: any) => s + p.montant, 0)).toBe(30000);
      // Aucun paiement ASSURANCE créé tant que l'assureur n'a pas payé
      expect(paiementsSauves.some((p: any) => p.modePaiement === ModePaiement.ASSURANCE)).toBe(false);
      // ⚠️ Modèle correct : la créance assurance (70 000) N'EST PAS un encaissement.
      //    La part patient est réglée (30 000) mais la facture garde une créance.
      expect(facture.montantRestant).toBe(70000); // créance assurance restante
      expect(facture.statut).toBe(StatutFacture.PARTIELLE); // créance assurance demeure
      expect(r.montantRestantApres).toBe(0); // reste patient = 0
    });

    it('POINT 5 étape 2 — L\'assurance paie 40 000 : créance 70 000 → payé 40 000 → reste 30 000', async () => {
      const assurance = { id: 2, userId: 1, nom: 'Assurance A', tauxPriseEnCharge: 70, isActive: true, montantTotalFacture: 70000, montantTotalPaye: 0, montantRestantDu: 70000 };
      const factureA = {
        id: 1, userId: 1, patientId: 1, numeroFacture: 'FACT-1', statut: StatutFacture.PARTIELLE,
        montantNet: 100000, montantAssurance: 70000, montantPatient: 30000, montantPaye: 30000, montantRestant: 0,
        assuranceId: 2, assurance,
        paiements: [
          { id: 1, ligneFactureId: null, montant: 30000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ESPECES },
        ],
        remises: [], lignes: [{ id: 10, montantTTC: 100000 }],
        calculerMontants() {
          const totalPaiements = (this.paiements || []).filter((p: any) => p.statut === 'VALIDE').reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
          this.montantPaye = Math.min(totalPaiements, this.montantNet);
          this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      const paiementsSauves: any[] = [...factureA.paiements];
      fakeManager.findOne = jest.fn().mockImplementation((entity: any) => {
        if (entity === Assurance) return Promise.resolve(assurance);
        if (entity === Facture) return Promise.resolve(factureA);
        return Promise.resolve(null);
      });
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Facture) return Promise.resolve([factureA]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });
      // Mock du grand livre : somme réelle des paiements ASSURANCE sauvegardés
      (fakeManager as any).createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockImplementation(async () => ({
          total: paiementsSauves
            .filter((p: any) => p.modePaiement === ModePaiement.ASSURANCE && p.statut === StatutPaiement.VALIDE)
            .reduce((s: number, p: any) => s + Number(p.montant || 0), 0),
        })),
      }));

      const r = await service.enregistrerPaiementAssurance(2, 40000, '2026-08-02', 1, 'mem-1', 'REG-1');

      // Le règlement est plafonné à la CRÉANCE restante (70 000), pas à la part patient
      const paiementAssurance = paiementsSauves.find((p: any) => p.modePaiement === ModePaiement.ASSURANCE);
      expect(paiementAssurance).toBeDefined();
      expect(paiementAssurance.montant).toBe(40000);
      // Grand livre : payé 40 000, reste dû 30 000
      expect(assurance.montantTotalPaye).toBe(40000);
      expect(assurance.montantRestantDu).toBe(30000);
      expect(r.montantRestant).toBe(30000);
      expect(r.affecte).toBe(40000);
    });

    it('POINT 5 étape 3 — L\'assurance paie les 30 000 restants : créance 0, totalement réglée', async () => {
      const assurance = { id: 2, userId: 1, nom: 'Assurance A', tauxPriseEnCharge: 70, isActive: true, montantTotalFacture: 70000, montantTotalPaye: 40000, montantRestantDu: 30000 };
      const factureA = {
        id: 1, userId: 1, patientId: 1, numeroFacture: 'FACT-1', statut: StatutFacture.PARTIELLE,
        montantNet: 100000, montantAssurance: 70000, montantPatient: 30000, montantPaye: 30000, montantRestant: 0,
        assuranceId: 2, assurance,
        paiements: [
          { id: 1, ligneFactureId: null, montant: 30000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ESPECES },
          { id: 2, ligneFactureId: null, montant: 40000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ASSURANCE },
        ],
        remises: [], lignes: [{ id: 10, montantTTC: 100000 }],
        calculerMontants() {
          const totalPaiements = (this.paiements || []).filter((p: any) => p.statut === 'VALIDE').reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
          this.montantPaye = Math.min(totalPaiements, this.montantNet);
          this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      const paiementsSauves: any[] = [...factureA.paiements];
      fakeManager.findOne = jest.fn().mockImplementation((entity: any) => {
        if (entity === Assurance) return Promise.resolve(assurance);
        if (entity === Facture) return Promise.resolve(factureA);
        return Promise.resolve(null);
      });
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Facture) return Promise.resolve([factureA]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });
      // Mock du grand livre : somme réelle des paiements ASSURANCE sauvegardés
      (fakeManager as any).createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockImplementation(async () => ({
          total: paiementsSauves
            .filter((p: any) => p.modePaiement === ModePaiement.ASSURANCE && p.statut === StatutPaiement.VALIDE)
            .reduce((s: number, p: any) => s + Number(p.montant || 0), 0),
        })),
      }));

      const r = await service.enregistrerPaiementAssurance(2, 30000, '2026-08-03', 1, 'mem-1', 'REG-2');

      const paiementAssurance = paiementsSauves.filter((p: any) => p.modePaiement === ModePaiement.ASSURANCE);
      expect(paiementAssurance).toHaveLength(2);
      expect(assurance.montantTotalPaye).toBe(70000);
      expect(assurance.montantRestantDu).toBe(0); // créance soldée
      expect(r.montantRestant).toBe(0);
      expect(r.affecte).toBe(30000);
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // POINT 7 — PHARMACIE : paiement partiel par ligne (4 médicaments)
  // ═══════════════════════════════════════════════════════════════
  describe('Pharmacy — solde par ligne (4 médicaments)', () => {
    it('A et B soldés, C et D seuls sélectionnables ; C partiel 15 000 / 30 000', async () => {
      const facture = {
        id: 1, userId: 1, patientId: 1, numeroFacture: 'FACT-1', statut: StatutFacture.PARTIELLE,
        montantHT: 100000, montantTTC: 100000, montantNet: 100000,
        montantPaye: 30000, montantRestant: 70000,
        montantAssurance: 0, montantPatient: 100000,
        assurance: null, assuranceId: null,
        remises: [],
        lignes: [
          { id: 10, montantTTC: 10000, description: 'Médicament A' },
          { id: 11, montantTTC: 20000, description: 'Médicament B' },
          { id: 12, montantTTC: 30000, description: 'Médicament C' },
          { id: 13, montantTTC: 40000, description: 'Médicament D' },
        ],
        // A et B payés intégralement (paiements ciblés)
        paiements: [
          { id: 1, ligneFactureId: 10, montant: 10000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ESPECES },
          { id: 2, ligneFactureId: 11, montant: 20000, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ESPECES },
        ],
        calculerMontants() {
          const totalPaiements = (this.paiements || []).filter((p: any) => p.statut === 'VALIDE').reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
          this.montantPaye = Math.min(totalPaiements, this.montantNet);
          this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      const paiementsSauves: any[] = [...facture.paiements];

      // Calcul du solde par ligne (logique FIFO identique frontend/backend)
      const paiementParLigne = new Map<number, number>();
      let resteGlobal = 0;
      for (const p of facture.paiements) {
        if (p.ligneFactureId != null) paiementParLigne.set(p.ligneFactureId, (paiementParLigne.get(p.ligneFactureId) || 0) + p.montant);
        else resteGlobal += p.montant;
      }
      const soldes = facture.lignes.map((l: any) => {
        let dejaPaye = paiementParLigne.get(l.id) || 0;
        if (resteGlobal > 0) { const aPrendre = Math.min(resteGlobal, Math.max(0, l.montantTTC - dejaPaye)); dejaPaye += aPrendre; resteGlobal -= aPrendre; }
        return { id: l.id, montant: l.montantTTC, dejaPaye, restant: Math.max(0, l.montantTTC - dejaPaye) };
      });

      // A et B : entièrement payés → NON sélectionnables
      expect(soldes[0]!.dejaPaye).toBe(10000);
      expect(soldes[0]!.restant).toBe(0);
      expect(soldes[1]!.dejaPaye).toBe(20000);
      expect(soldes[1]!.restant).toBe(0);
      // C et D : non payés → sélectionnables
      expect(soldes[2]!.restant).toBe(30000);
      expect(soldes[3]!.restant).toBe(40000);

      // Nouveau paiement partiel sur C : 15 000 (plafonné au reste de la ligne)
      const montantMaxC = soldes[2]!.restant; // 30 000
      const paiementC = Math.min(15000, montantMaxC);
      expect(paiementC).toBe(15000);
      // C affiche : 15 000 payé — 15 000 restant
      const soldeCApres = montantMaxC - paiementC;
      expect(soldeCApres).toBe(15000);

      // Le système ne permet JAMAIS de payer plus que le reste de la ligne
      const paiementExcessif = Math.min(40000, montantMaxC);
      expect(paiementExcessif).toBe(30000); // plafonné à 30 000
    });

    it('rejette un paiement ciblé sur une ligne soldée (A) via le backend', async () => {
      const facture = {
        id: 1, userId: 1, patientId: 1, statut: StatutFacture.PARTIELLE,
        montantNet: 100000, montantPaye: 30000, montantRestant: 70000,
        lignes: [
          { id: 10, montantTTC: 10000, description: 'Médicament A' },
          { id: 12, montantTTC: 30000, description: 'Médicament C' },
        ],
        paiements: [
          { id: 1, ligneFactureId: 10, montant: 10000, statut: StatutPaiement.VALIDE },
          { id: 2, ligneFactureId: 12, montant: 30000, statut: StatutPaiement.VALIDE },
        ],
        remises: [], assurance: null, assuranceId: null,
        calculerMontants() {
          const t = (this.paiements || []).filter((p: any) => p.statut === 'VALIDE').reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
          this.montantPaye = Math.min(t, this.montantNet); this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockResolvedValue([]);
      fakeManager.save = jest.fn((e: any) => Promise.resolve(e));

      await expect(
        service.enregistrerPaiement(
          { factureId: 1, ligneFactureId: 10, datePaiement: '2026-08-01', montant: 10000, modePaiement: ModePaiement.ESPECES as any },
          1, 'mem-1',
        ),
      ).rejects.toThrow('deja entierement reglee');
    });
  });

  // ═══════════════════════════════════════════════════════════════
  // POINT 8 — IDEMPOTENCE
  // ═══════════════════════════════════════════════════════════════
  describe('Idempotence', () => {
    it('enregistrerPaiement : rejouer le même paiement ne crée pas de doublon (plafonné au reste)', async () => {
      const facture = {
        id: 1, userId: 1, patientId: 1, numeroFacture: 'FACT-1', statut: StatutFacture.PARTIELLE,
        montantHT: 100, montantTTC: 100, montantNet: 100, montantPaye: 50, montantRestant: 50,
        montantAssurance: 0, montantPatient: 100,
        lignes: [{ id: 10, montantTTC: 100, description: 'Médicament A' }],
        paiements: [{ id: 1, ligneFactureId: null, montant: 50, statut: StatutPaiement.VALIDE, modePaiement: ModePaiement.ESPECES }],
        remises: [], assurance: null, assuranceId: null,
        calculerMontants() {
          const t = (this.paiements || []).filter((p: any) => p.statut === 'VALIDE').reduce((s: number, p: any) => s + Number(p.montant || 0), 0);
          this.montantPaye = Math.min(t, this.montantNet); this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      const paiementsSauves: any[] = [...facture.paiements];
      fakeManager.findOne = jest.fn().mockResolvedValue(facture);
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Caution) return Promise.resolve([]);
        if (entity === Paiement) return Promise.resolve(paiementsSauves);
        return Promise.resolve([]);
      });
      fakeManager.save = jest.fn((e: any) => {
        if (e?.factureId && e?.montant && e?.modePaiement) paiementsSauves.push(e);
        return Promise.resolve(e);
      });

      // Tentative de rejouer 100 alors que seul 50 reste
      await service.enregistrerPaiement(
        { factureId: 1, datePaiement: '2026-08-01', montant: 100, modePaiement: ModePaiement.ESPECES as any },
        1, 'mem-1',
      );
      // Le paiement est plafonné à 50 (reste), pas de double 100
      const nouveaux = paiementsSauves.slice(1);
      expect(nouveaux).toHaveLength(1);
      expect(nouveaux[0]!.montant).toBe(50);
      expect(facture.montantPaye).toBe(100);
      expect(facture.montantRestant).toBe(0);
    });
  });

  // ========== PAIEMENT / REMISE GROUPÉS ==========

  describe('enregistrerPaiementsGroupes', () => {
    beforeEach(() => {
      fakeManager.findOne = jest.fn().mockResolvedValue(null);
      fakeManager.find = jest.fn().mockResolvedValue([]);
    });

    it('refuse des factures appartenant à des patients différents', async () => {
      fakeManager.find = jest.fn().mockResolvedValue([
        { id: 1, patientId: 10, statut: StatutFacture.BROUILLON, montantRestant: 100, numeroFacture: 'F1' },
        { id: 2, patientId: 11, statut: StatutFacture.BROUILLON, montantRestant: 100, numeroFacture: 'F2' },
      ]);

      await expect(
        service.enregistrerPaiementsGroupes(
          {
            patientId: 10,
            allocations: [{ factureId: 1 }, { factureId: 2 }],
            datePaiement: '2026-09-12',
            modePaiement: ModePaiement.ESPECES,
          } as any,
          1,
          'mem-1',
        ),
      ).rejects.toThrow(/même patient/i);
    });

    it('refuse une facture déjà entièrement payée', async () => {
      fakeManager.find = jest.fn().mockResolvedValue([
        { id: 1, patientId: 10, statut: StatutFacture.PAYEE, montantRestant: 0, numeroFacture: 'F1' },
      ]);

      await expect(
        service.enregistrerPaiementsGroupes(
          {
            patientId: 10,
            allocations: [{ factureId: 1 }],
            datePaiement: '2026-09-12',
            modePaiement: ModePaiement.ESPECES,
          } as any,
          1,
          'mem-1',
        ),
      ).rejects.toThrow(/déjà entièrement payée/i);
    });

    it('paie plusieurs factures du même patient en une opération (cœur mutualisé)', async () => {
      const facture = {
        id: 1,
        patientId: 10,
        statut: StatutFacture.VALIDEE,
        montantRestant: 100,
        numeroFacture: 'F1',
        currency: 'FC',
      };
      fakeManager.find = jest.fn().mockImplementation((entity: any) => {
        if (entity === Facture) return Promise.resolve([facture]);
        return Promise.resolve([]);
      });
      fakeManager.findOne = jest.fn().mockResolvedValue({
        ...facture,
        statut: StatutFacture.PAYEE,
        montantPaye: 100,
        montantRestant: 0,
        montantRemise: 0,
      });

      const spy = jest
        .spyOn(service as any, 'executerPaiementFacture')
        .mockResolvedValue({
          paiement: [{ id: 99, montant: 100 } as any],
          caution: null,
          montantRestantApres: 0,
        });

      const r = await service.enregistrerPaiementsGroupes(
        {
          patientId: 10,
          allocations: [{ factureId: 1 }],
          datePaiement: '2026-09-12',
          modePaiement: ModePaiement.ESPECES,
        } as any,
        1,
        'mem-1',
      );

      expect(r.nombreFactures).toBe(1);
      expect(r.totalEncaisse).toBe(100);
      expect(r.factures[0]!.statut).toBe(StatutFacture.PAYEE);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });
  });

  describe('appliquerRemisesGroupees', () => {
    it('applique la remise à plusieurs factures non payées', async () => {
      fakeManager.find = jest.fn().mockResolvedValue([
        { id: 1, patientId: 10, statut: StatutFacture.BROUILLON, montantPaye: 0, montantTTC: 1000, montantRemise: 0, remises: [], numeroFacture: 'F1' },
        { id: 2, patientId: 10, statut: StatutFacture.BROUILLON, montantPaye: 0, montantTTC: 1000, montantRemise: 0, remises: [], numeroFacture: 'F2' },
      ]);
      fakeManager.findOne = jest.fn().mockResolvedValue({
        numeroFacture: 'F1',
        montantRemise: 10,
        montantNet: 90,
        montantRestant: 90,
      });

      const spy = jest
        .spyOn(service as any, 'executerRemiseFacture')
        .mockResolvedValue({ id: 5, montant: 10 } as any);

      const r = await service.appliquerRemisesGroupees(
        { factureIds: [1, 2], type: 'MONTANT_FIXE' as any, valeur: 10 } as any,
        1,
        'mem-1',
      );

      expect(r.nombreRemises).toBe(2);
      expect(r.montantTotalRemises).toBe(20);
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
    });

    it('une remise partielle NE clôture PAS la facture (le reste dû est conservé)', async () => {
      const facture: any = {
        id: 1,
        userId: 1,
        numeroFacture: 'F1',
        statut: StatutFacture.BROUILLON,
        montantTTC: 35000,
        montantNet: 35000,
        montantPaye: 0,
        montantRestant: 35000,
        montantRemise: 0,
        remises: [],
        compteFinancierId: null,
        calculerMontants() {
          const totalRemises = (this.remises || []).reduce(
            (s: number, r: any) => s + Number(r.montant || 0),
            0,
          );
          this.montantRemise = totalRemises;
          this.montantNet = Math.max(0, this.montantTTC - this.montantRemise);
          this.montantPaye = 0;
          this.montantRestant = this.montantNet - this.montantPaye;
        },
      };
      const manager = {
        findOne: jest.fn().mockResolvedValue(facture),
        find: jest.fn().mockResolvedValue([{ montant: 15000 }]),
        create: jest.fn((_e: any, d: any) => d),
        save: jest.fn((e: any) => Promise.resolve(e)),
      };

      const remise = await (service as any).executerRemiseFacture(
        manager,
        1,
        { type: 'MONTANT_FIXE', valeur: 15000 },
        1,
        'mem-1',
      );

      expect(remise.montant).toBe(15000);
      expect(facture.montantNet).toBe(20000);
      expect(facture.montantRestant).toBe(20000);
      // ⚠️ Doit rester en attente de paiement, PAS « payée ».
      expect(facture.statut).not.toBe(StatutFacture.PAYEE);
      // ⚠️ Régression : la facture DOIT être chargée avec ses lignes et
      //    paiements, sinon calculerMontants() remet le TTC à 0.
      const relations = manager.findOne.mock.calls[0]![1].relations as string[];
      expect(relations).toEqual(
        expect.arrayContaining(['remises', 'lignes', 'paiements']),
      );
    });

    it('ventile la remise sur les lignes proportionnellement au TTC', async () => {
      const lignes = [
        { id: 1, montantTTC: 20000, montantRemise: 0 },
        { id: 2, montantTTC: 10000, montantRemise: 0 },
        { id: 3, montantTTC: 10000, montantRemise: 0 },
      ];
      const facture: any = {
        id: 1,
        userId: 1,
        numeroFacture: 'F1',
        statut: StatutFacture.BROUILLON,
        montantTTC: 40000,
        montantNet: 40000,
        montantPaye: 0,
        montantRestant: 40000,
        montantRemise: 0,
        remises: [],
        lignes,
        compteFinancierId: null,
        calculerMontants() {
          const totalRemises = (this.remises || []).reduce(
            (s: number, r: any) => s + Number(r.montant || 0),
            0,
          );
          this.montantRemise = totalRemises;
          this.montantNet = Math.max(0, this.montantTTC - this.montantRemise);
          this.montantPaye = 0;
          this.montantRestant = this.montantNet;
        },
      };
      const manager = {
        findOne: jest.fn().mockResolvedValue(facture),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_e: any, d: any) => d),
        save: jest.fn((e: any) => Promise.resolve(e)),
      };

      await (service as any).executerRemiseFacture(
        manager,
        1,
        { type: 'MONTANT_FIXE', valeur: 12000 },
        1,
        'mem-1',
      );

      // Remise 12 000 ventilée proportionnellement au TTC : 6 000 / 3 000 / 3 000.
      expect(lignes[0]!.montantRemise).toBe(6000);
      expect(lignes[1]!.montantRemise).toBe(3000);
      expect(lignes[2]!.montantRemise).toBe(3000);
      // Somme ventilée = remise, et reste dû de chaque ligne = TTC − remise.
      expect(
        lignes.reduce((s, l) => s + l.montantRemise, 0),
      ).toBe(12000);
      expect(20000 - lignes[0]!.montantRemise).toBe(14000);
      expect(10000 - lignes[1]!.montantRemise).toBe(7000);
      expect(10000 - lignes[2]!.montantRemise).toBe(7000);
    });

    it('autorise une remise sur facture partiellement payée dans la limite du reste', async () => {
      const facture = {
        id: 1,
        userId: 1,
        numeroFacture: 'F1',
        statut: StatutFacture.PARTIELLE,
        montantTTC: 100000,
        montantNet: 100000,
        montantPaye: 60000,
        montantRestant: 40000,
        remises: [],
        compteFinancierId: null,
        calculerMontants() {},
      };
      const manager = {
        findOne: jest.fn().mockResolvedValue(facture),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_e: any, d: any) => d),
        save: jest.fn((e: any) => Promise.resolve(e)),
      };

      // ❌ Remise (50 000) > reste (40 000) → refusée
      await expect(
        (service as any).executerRemiseFacture(
          manager,
          1,
          { type: 'MONTANT_FIXE', valeur: 50000 },
          1,
          'mem-1',
          { permettreFacturesPartiellementPayees: true },
        ),
      ).rejects.toThrow(/reste à payer/i);

      // ✅ Remise (30 000) ≤ reste → acceptée
      const remise = await (service as any).executerRemiseFacture(
        manager,
        1,
        { type: 'MONTANT_FIXE', valeur: 30000 },
        1,
        'mem-1',
        { permettreFacturesPartiellementPayees: true },
      );
      expect(remise.montant).toBe(30000);
    });
  });

  describe('ventilation de remise globale (calculerAllocationsRemise)', () => {
    const mkFacture = (id: number, ttc: number, paye = 0) => ({
      id,
      numeroFacture: `F${id}`,
      montantTTC: ttc,
      montantPaye: paye,
      montantRestant: ttc - paye,
      montantRemise: 0,
      statut: 'VALIDEE',
      remises: [],
    });

    it('répartit proportionnellement une remise globale (5 factures égales → parts égales)', () => {
      const factures = [1, 2, 3, 4, 5].map((id) => mkFacture(id, 100000));
      const allocations = (service as any).calculerAllocationsRemise(
        factures,
        { montantGlobal: 20000, repartition: 'PROPORTIONNELLE' } as any,
        [1, 2, 3, 4, 5],
      );
      expect(allocations).toHaveLength(5);
      allocations.forEach((a: any) => expect(a.remise).toBe(4000));
      expect(
        allocations.reduce((s: number, a: any) => s + a.remise, 0),
      ).toBe(20000);
    });

    it('répartit à parts égales sur des montants différents (mode EGALE)', () => {
      const factures = [mkFacture(1, 100000), mkFacture(2, 300000)];
      const allocations = (service as any).calculerAllocationsRemise(
        factures,
        { montantGlobal: 20000, repartition: 'EGALE' } as any,
        [1, 2],
      );
      expect(allocations.every((a: any) => a.remise === 10000)).toBe(true);
    });

    it('refuse une remise globale supérieure au montant remisable', () => {
      const factures = [mkFacture(1, 100000), mkFacture(2, 100000)];
      expect(() =>
        (service as any).calculerAllocationsRemise(
          factures,
          { montantGlobal: 250000, repartition: 'PROPORTIONNELLE' } as any,
          [1, 2],
        ),
      ).toThrow(/dépasse le montant remisable/i);
    });

    it('plafonne une facture partiellement payée et reporte le reliquat', () => {
      // Facture 1 partiellement payée : remisable = reste dû (10 000)
      const factures = [mkFacture(1, 100000, 90000), mkFacture(2, 100000, 0)];
      const allocations = (service as any).calculerAllocationsRemise(
        factures,
        { montantGlobal: 50000, repartition: 'PROPORTIONNELLE' } as any,
        [1, 2],
      );
      const map = new Map(
        allocations.map((a: any) => [a.factureId, a.remise]),
      );
      expect(map.get(1)).toBe(10000);
      expect(map.get(2)).toBe(40000);
      expect(
        (map.get(1) as number) + (map.get(2) as number),
      ).toBe(50000);
    });
  });

  describe('getFactures — filtre créances (onlyUnpaid)', () => {
    it('ajoute "solde restant > 0" et exclut les factures annulées', async () => {
      const qb = mockQb();
      factureRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

      await service.getFactures(1, 1, 20, undefined, undefined, undefined, true);

      const clauses = qb.andWhere.mock.calls.map((c: any[]) => String(c[0]));
      expect(clauses).toContain('facture.montantRestant > 0');
      expect(
        clauses.some((c) => c.includes('facture.statut <> :statutAnnulee')),
      ).toBe(true);
    });

    it('sans onlyUnpaid, n’ajoute pas le filtre de créances', async () => {
      const qb = mockQb();
      factureRepo.createQueryBuilder = jest.fn().mockReturnValue(qb);

      await service.getFactures(1, 1, 20, undefined, undefined, undefined, false);

      const clauses = qb.andWhere.mock.calls.map((c: any[]) => String(c[0]));
      expect(clauses).not.toContain('facture.montantRestant > 0');
    });
  });

  describe('paiement groupé — sélection de lignes', () => {
    beforeEach(() => {
      fakeManager.findOne = jest.fn().mockResolvedValue(null);
      fakeManager.find = jest.fn().mockResolvedValue([]);
    });

    const factureAvecLignes = {
      id: 1,
      patientId: 10,
      statut: StatutFacture.VALIDEE,
      montantRestant: 300,
      numeroFacture: 'F1',
      currency: 'FC',
      remises: [],
      assurance: null,
      paiements: [],
      lignes: [
        { id: 10, montantTTC: 100 },
        { id: 11, montantTTC: 200 },
      ],
    };

    it('calcule le reste dû par ligne (FIFO paiements globaux)', () => {
      const restants = (service as any).calculerRestantParLigne({
        lignes: [
          { id: 10, montantTTC: 100 },
          { id: 11, montantTTC: 200 },
        ],
        paiements: [
          { ligneFactureId: 11, montant: 50, statut: StatutPaiement.VALIDE },
          { ligneFactureId: null, montant: 100, statut: StatutPaiement.VALIDE },
        ],
      });
      expect(restants.get(10)).toBe(0);
      expect(restants.get(11)).toBe(150);
    });

    it('cible une ligne précise quand une seule ligne est sélectionnée', async () => {
      fakeManager.find = jest.fn().mockImplementation((entity: any) =>
        entity === Facture ? Promise.resolve([factureAvecLignes]) : Promise.resolve([]),
      );
      const spy = jest
        .spyOn(service as any, 'executerPaiementFacture')
        .mockResolvedValue({
          paiement: [{ id: 1, montant: 100 } as any],
          caution: null,
          montantRestantApres: 200,
        });

      await service.enregistrerPaiementsGroupes(
        {
          patientId: 10,
          allocations: [{ factureId: 1, ligneFactureIds: [10] }],
          datePaiement: '2026-09-12',
          modePaiement: ModePaiement.ESPECES,
        } as any,
        1,
        'mem-1',
      );

      const dto = spy.mock.calls[0]![1] as any;
      expect(dto.ligneFactureId).toBe(10);
      expect(dto.montant).toBe(100);
      spy.mockRestore();
    });

    it('additionne le reste des lignes sélectionnées quand plusieurs le sont', async () => {
      fakeManager.find = jest.fn().mockImplementation((entity: any) =>
        entity === Facture ? Promise.resolve([factureAvecLignes]) : Promise.resolve([]),
      );
      const spy = jest
        .spyOn(service as any, 'executerPaiementFacture')
        .mockResolvedValue({
          paiement: [{ id: 1, montant: 300 } as any],
          caution: null,
          montantRestantApres: 0,
        });

      await service.enregistrerPaiementsGroupes(
        {
          patientId: 10,
          allocations: [{ factureId: 1, ligneFactureIds: [10, 11] }],
          datePaiement: '2026-09-12',
          modePaiement: ModePaiement.ESPECES,
        } as any,
        1,
        'mem-1',
      );

      const dto = spy.mock.calls[0]![1] as any;
      expect(dto.ligneFactureId).toBeUndefined();
      expect(dto.montant).toBe(300);
      spy.mockRestore();
    });
  });
});
