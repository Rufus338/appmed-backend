import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DataSource } from 'typeorm';
import { FacturationService } from './facturation.service';
import { Facture, StatutFacture, TypeFacture } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Paiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { Assurance } from './assurance.entity';
import { Tarif } from './tarif.entity';
import { Caution, MouvementCaution } from './caution.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Department } from '../department/department.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../common/currency/currency.service';
import { AuditService } from '../audit/audit.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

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
    groupBy: jest.fn().mockReturnThis(),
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
          statut: StatutFacture.BROUILLON,
          patientId: 1,
          consultationId: 5,
        }),
      );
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
      const existingFacture = { id: 777, dispensationId: 100, userId: 1, statut: StatutFacture.BROUILLON, montantHT: 0 };
      fakeManager.findOne = jest.fn().mockResolvedValue(existingFacture);
      fakeManager.save = jest.fn((e: any) => Promise.resolve({ ...e, id: 777 }));

      const r = await service.genererFactureDispensation(100, 1, 'mem-1');

      // Aucune création de nouvelle facture : fakeManager.create ne doit pas être appelé
      const createCalls = fakeManager.create.mock.calls;
      const factureCreates = createCalls.filter((c: any[]) => (c[1] as any)?.dispensationId !== undefined && (c[1] as any)?.type === TypeFacture.PHARMACIE);
      expect(factureCreates).toHaveLength(0);
      expect(r.id).toBe(777);
      // Les lignes sont réécrites (upsert)
      expect(fakeManager.delete).toHaveBeenCalled();
      expect(fakeManager.insert).toHaveBeenCalled();
      // Les montants sont recalculés sur la facture existante
      expect(fakeManager.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 777, montantHT: 200, montantTTC: 200 }),
      );
    });
  });
});
