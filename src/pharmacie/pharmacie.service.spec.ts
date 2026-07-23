/**
 * 🧪 src/pharmacie/pharmacie.service.spec.ts
 *
 * Tests unitaires pour PharmacieService :
 * - CRUD médicaments
 * - Auto-dispensation (@OnEvent ordonnance.creee)
 * - Dispensation partielle/complète
 * - Statistiques
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { PharmacieService } from './pharmacie.service';
import { Medicament, MedicamentType, CategorieMedicament, VoieAdministration } from './medicament.entity';
import { Stock } from './stock.entity';
import { Dispensation, StatutDispensation } from './dispensation.entity';
import { LigneDispensation } from './ligne-dispensation.entity';
import { EntreeStock } from './entree-stock.entity';
import { LigneEntree } from './ligne-entree.entity';
import { SortieStock } from './sortie-stock.entity';
import { LigneSortie } from './ligne-sortie.entity';
import { Inventaire } from './inventaire.entity';
import { LigneInventaire } from './ligne-inventaire.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../common/currency/currency.service';

describe('PharmacieService', () => {
  let service: PharmacieService;
  let medicamentRepo: jest.Mocked<Repository<Medicament>>;
  let stockRepo: jest.Mocked<Repository<Stock>>;
  let dispensationRepo: jest.Mocked<Repository<Dispensation>>;
  let ligneDispensationRepo: jest.Mocked<Repository<LigneDispensation>>;
  let cacheManager: jest.Mocked<Cache>;

  beforeEach(async () => {
    medicamentRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((e) => Promise.resolve(e)),
      findOne: jest.fn(),
      find: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getRawOne: jest.fn().mockResolvedValue({}),
        getCount: jest.fn().mockResolvedValue(0),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        clone: jest.fn().mockReturnThis(),
      }),
    } as any;

    stockRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((e) => Promise.resolve(e)),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getRawOne: jest.fn().mockResolvedValue({ totalValue: 0 }),
        getCount: jest.fn().mockResolvedValue(0),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
      }),
    } as any;

    dispensationRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((e) => Promise.resolve(e)),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getCount: jest.fn().mockResolvedValue(0),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
      }),
    } as any;

    ligneDispensationRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((e) => Promise.resolve(e)),
      createQueryBuilder: jest.fn().mockReturnValue({
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      }),
    } as any;

    cacheManager = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn(),
      del: jest.fn(),
      reset: jest.fn(),
      wrap: jest.fn(),
      store: { keys: jest.fn() },
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PharmacieService,
        { provide: getRepositoryToken(Medicament), useValue: medicamentRepo },
        { provide: getRepositoryToken(Stock), useValue: stockRepo },
        { provide: getRepositoryToken(EntreeStock), useValue: { create: jest.fn(), save: jest.fn() } },
        { provide: getRepositoryToken(LigneEntree), useValue: { create: jest.fn(), save: jest.fn() } },
        { provide: getRepositoryToken(Dispensation), useValue: dispensationRepo },
        { provide: getRepositoryToken(LigneDispensation), useValue: ligneDispensationRepo },
        { provide: getRepositoryToken(SortieStock), useValue: { create: jest.fn(), save: jest.fn() } },
        { provide: getRepositoryToken(LigneSortie), useValue: { create: jest.fn(), save: jest.fn() } },
        { provide: getRepositoryToken(Inventaire), useValue: {} },
        { provide: getRepositoryToken(LigneInventaire), useValue: {} },
        { provide: getRepositoryToken(Ordonnance), useValue: { findOne: jest.fn(), createQueryBuilder: jest.fn().mockReturnValue({ where: jest.fn().mockReturnThis(), getOne: jest.fn() }) } },
        { provide: DataSource, useValue: { transaction: jest.fn() } },
        { provide: CACHE_MANAGER, useValue: cacheManager },
        { provide: CursorPaginationService, useValue: { paginate: jest.fn() } },
        { provide: CurrencyService, useValue: { convertToAll: jest.fn().mockResolvedValue({}) } },
      ],
    }).compile();

    service = module.get<PharmacieService>(PharmacieService);
  });

  // =====================================================
  // CRUD MÉDICAMENTS
  // =====================================================
  describe('createMedicament', () => {
    it('devrait créer un médicament avec les champs obligatoires', async () => {
      const dto = {
        nom: 'Paracétamol',
        dci: 'Paracetamol',
        forme: 'COMPRIME',
        dosage: '500mg',
        type: MedicamentType.MEDICAMENT,
      };

      const result = await service.createMedicament(dto, 1);
      expect(result.nom).toBe('Paracétamol');
      expect(result.dci).toBe('Paracetamol');
      expect(medicamentRepo.create).toHaveBeenCalled();
      expect(medicamentRepo.save).toHaveBeenCalled();
    });

    it('devrait créer un médicament avec voie d\'administration', async () => {
      const dto = {
        nom: 'Amoxicilline',
        dci: 'Amoxicillin',
        forme: 'GELULE',
        dosage: '500mg',
        type: MedicamentType.MEDICAMENT,
        voieAdministration: VoieAdministration.ORALE,
      };

      const result = await service.createMedicament(dto, 1);
      expect(result.voieAdministration).toBe(VoieAdministration.ORALE);
    });

    it('devrait invalider le cache après création', async () => {
      const dto = { nom: 'Test', dci: 'Test', forme: 'COMPRIME', type: MedicamentType.MEDICAMENT };
      await service.createMedicament(dto, 1);
      // Le cache version bump devrait être appelé
      expect(cacheManager.set).toHaveBeenCalled();
    });
  });

  describe('getMedicaments', () => {
    it('devrait retourner une liste paginée', async () => {
      const result = await service.getMedicaments(1, 1, 10);
      expect(result).toBeDefined();
      expect(result.data || result.items).toBeDefined();
    });

    it('devrait filtrer par recherche texte', async () => {
      await service.getMedicaments(1, 1, 10, 'para');
      // La recherche devrait être passée au queryBuilder
      expect(medicamentRepo.createQueryBuilder).toHaveBeenCalled();
    });
  });

  describe('updateMedicament', () => {
    it('devrait mettre à jour un médicament existant', async () => {
      const existing = { id: 1, nom: 'Old', dci: 'Old', userId: 1, isActive: true } as Medicament;
      (medicamentRepo as any).createQueryBuilder().getOne = jest.fn().mockResolvedValue(existing);

      const result = await service.updateMedicament(1, { nom: 'New' }, 1);
      expect(result.nom).toBe('New');
    });
  });

  // =====================================================
  // AUTO-DISPENSATION (ordonnance.creee)
  // =====================================================
  describe('handleOrdonnanceCreee (auto-dispensation)', () => {
    it('devrait créer une dispensation EN_ATTENTE à partir d\'une ordonnance', async () => {
      const event = {
        ordonnanceId: 42,
        patientId: 7,
        consultationId: 3,
        userId: 1,
        medicaments: [
          { nom: 'Paracétamol', forme: 'COMPRIME', frequence: '3x/jour', dosage: '500mg', duree: '7 jours' },
          { nom: 'Amoxicilline', forme: 'GELULE', frequence: '2x/jour', dosage: '1g', duree: '10 jours' },
        ],
      };

      await service.handleOrdonnanceCreee(event as any);

      expect(dispensationRepo.create).toHaveBeenCalled();
      expect(dispensationRepo.save).toHaveBeenCalled();

      const createCall = (dispensationRepo.create as jest.Mock).mock.calls[0][0];
      expect(createCall.statut).toBe(StatutDispensation.EN_ATTENTE);
      expect(createCall.ordonnanceId).toBe(42);
      expect(createCall.patientId).toBe(7);
      expect(createCall.lignes).toHaveLength(2);
      expect(createCall.lignes[0].posologie).toBe('3x/jour');
      expect(createCall.lignes[0].duree).toBe('7 jours');
    });

    it('ne devrait pas crasher si l\'ordonnance n\'a pas de médicaments', async () => {
      const event = { ordonnanceId: 1, patientId: 1, userId: 1, medicaments: [] };
      await expect(service.handleOrdonnanceCreee(event as any)).resolves.not.toThrow();
      expect(dispensationRepo.create).toHaveBeenCalled();
      const createCall = (dispensationRepo.create as jest.Mock).mock.calls[0][0];
      expect(createCall.lignes).toHaveLength(0);
    });

    it('ne devrait pas crasher si la sauvegarde échoue', async () => {
      dispensationRepo.save.mockRejectedValueOnce(new Error('DB error'));
      const event = { ordonnanceId: 1, patientId: 1, userId: 1, medicaments: [{ nom: 'X', forme: 'Y', frequence: 'Z' }] };
      // Ne doit pas throw — l'auto-dispensation échoue silencieusement
      await expect(service.handleOrdonnanceCreee(event as any)).resolves.not.toThrow();
    });

    it('devrait lier l\'ordonnance et la consultation', async () => {
      const event = {
        ordonnanceId: 99,
        patientId: 5,
        consultationId: 12,
        hospitalizationId: undefined,
        userId: 1,
        medicaments: [{ nom: 'Ibuprofène', forme: 'COMPRIME', frequence: '1x/jour' }],
      };

      await service.handleOrdonnanceCreee(event as any);
      const createCall = (dispensationRepo.create as jest.Mock).mock.calls[0][0];
      expect(createCall.consultationId).toBe(12);
      expect(createCall.hospitalizationId).toBeUndefined();
    });

    it('devrait lier l\'hospitalisation si fournie', async () => {
      const event = {
        ordonnanceId: 100,
        patientId: 8,
        hospitalizationId: 5,
        userId: 1,
        medicaments: [{ nom: 'Ceftriaxone', forme: 'INJECTABLE', frequence: '2x/jour' }],
      };

      await service.handleOrdonnanceCreee(event as any);
      const createCall = (dispensationRepo.create as jest.Mock).mock.calls[0][0];
      expect(createCall.hospitalizationId).toBe(5);
    });
  });

  // =====================================================
  // STATISTIQUES
  // =====================================================
  describe('getPharmacieStats', () => {
    it('devrait retourner les statistiques globales', async () => {
      const stats = await service.getPharmacieStats(1);
      expect(stats).toBeDefined();
      expect(stats.totalMedicaments).toBeDefined();
      expect(stats.rupturesStock).toBeDefined();
      expect(stats.peremptionsProches).toBeDefined();
      expect(stats.dispensationsMois).toBeDefined();
    });
  });

  describe('getRupturesStock', () => {
    it('devrait retourner les stocks en rupture', async () => {
      const ruptures = await service.getRupturesStock(1);
      expect(Array.isArray(ruptures)).toBe(true);
    });
  });

  describe('getPeremptionsProches', () => {
    it('devrait retourner les péremptions proches', async () => {
      const peremptions = await service.getPeremptionsProches(1);
      expect(Array.isArray(peremptions)).toBe(true);
    });
  });
});
