/**
 * ✅ Tests de Cache Redis
 * Vérifie le fonctionnement du cache (hit/miss, invalidation)
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { PharmacieService } from '../../pharmacie/pharmacie.service';
import { Medicament } from '../../pharmacie/medicament.entity';
import { Stock } from '../../pharmacie/stock.entity';
import { EntreeStock } from '../../pharmacie/entree-stock.entity';
import { LigneEntree } from '../../pharmacie/ligne-entree.entity';
import { Dispensation } from '../../pharmacie/dispensation.entity';
import { LigneDispensation } from '../../pharmacie/ligne-dispensation.entity';
import { SortieStock } from '../../pharmacie/sortie-stock.entity';
import { LigneSortie } from '../../pharmacie/ligne-sortie.entity';
import { Inventaire } from '../../pharmacie/inventaire.entity';
import { LigneInventaire } from '../../pharmacie/ligne-inventaire.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { CursorPaginationService } from '../../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../../common/currency/currency.service';

describe('Cache Redis - Pharmacie', () => {
  let pharmacieService: PharmacieService;
  let cacheManager: Cache;
  let medicamentRepo: Repository<Medicament>;

  const userId = 1;
  const medicamentId = 1;

  beforeEach(async () => {
    const mockRepository = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PharmacieService,
        {
          provide: getRepositoryToken(Medicament),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Stock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(EntreeStock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneEntree),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Dispensation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneDispensation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(SortieStock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneSortie),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Inventaire),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneInventaire),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockRepository,
        },
        {
          provide: DataSource,
          useValue: {
            createQueryRunner: jest.fn().mockReturnValue({
              connect: jest.fn(),
              startTransaction: jest.fn(),
              commitTransaction: jest.fn(),
              rollbackTransaction: jest.fn(),
              release: jest.fn(),
            }),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
            reset: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
          },
        },
        {
          provide: CurrencyService,
          useValue: {
            convert: jest.fn(),
            format: jest.fn(),
          },
        },
      ],
    }).compile();

    pharmacieService = module.get<PharmacieService>(PharmacieService);
    cacheManager = module.get<Cache>(CACHE_MANAGER);
    medicamentRepo = module.get<Repository<Medicament>>(getRepositoryToken(Medicament));
  });

  it('Cache HIT retourne les données depuis Redis', async () => {
    const cachedMedicament = { id: medicamentId, userId, nom: 'Paracétamol' };
    const cacheKey = `medicament:${userId}:${medicamentId}`;

    (cacheManager.get as jest.Mock).mockResolvedValue(cachedMedicament);

    const result = await pharmacieService.getMedicament(medicamentId, userId);

    expect(cacheManager.get).toHaveBeenCalledWith(cacheKey);
    expect(result).toEqual(cachedMedicament);
    // Ne doit pas appeler createQueryBuilder si cache HIT
    expect(medicamentRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('Cache MISS charge depuis la DB et met en cache', async () => {
    const medicament = { id: medicamentId, userId, nom: 'Paracétamol' };
    const cacheKey = `medicament:${userId}:${medicamentId}`;

    (cacheManager.get as jest.Mock).mockResolvedValue(null); // Cache MISS

    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(medicament),
    };

    (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(mockQueryBuilder);

    const result = await pharmacieService.getMedicament(medicamentId, userId);

    expect(cacheManager.get).toHaveBeenCalledWith(cacheKey);
    expect(mockQueryBuilder.getOne).toHaveBeenCalled();
    expect(cacheManager.set).toHaveBeenCalledWith(cacheKey, medicament, 300000); // TTL: 300s
    expect(result).toEqual(medicament);
  });

  it('Invalidation cache après update', async () => {
    const medicament = { id: medicamentId, userId, nom: 'Paracétamol' };
    const cacheKeyDetail = `medicament:${userId}:${medicamentId}`;
    const cacheKeyList = `medicaments:${userId}`;

    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(medicament),
    };

    (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(mockQueryBuilder);
    (medicamentRepo.save as jest.Mock).mockResolvedValue(medicament);
    (cacheManager.get as jest.Mock).mockResolvedValue(null);

    await pharmacieService.updateMedicament(medicamentId, { nom: 'Aspirine' }, userId);

    // Vérifier que le cache est invalidé
    expect(cacheManager.del).toHaveBeenCalledWith(cacheKeyDetail);
    expect(cacheManager.del).toHaveBeenCalledWith(cacheKeyList);
  });
});

