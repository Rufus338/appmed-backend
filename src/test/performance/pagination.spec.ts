/**
 * ✅ Tests de Pagination Cursor-Based
 * Vérifie le comportement de la pagination cursor-based
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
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
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CurrencyService } from '../../common/currency/currency.service';

describe('Pagination Cursor-Based - Pharmacie', () => {
  let pharmacieService: PharmacieService;
  let cursorPaginationService: CursorPaginationService;
  let medicamentRepo: Repository<Medicament>;
  let cacheManager: Cache;

  const userId = 1;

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
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
            reset: jest.fn().mockResolvedValue(undefined),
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
    cursorPaginationService = module.get<CursorPaginationService>(CursorPaginationService);
    medicamentRepo = module.get<Repository<Medicament>>(getRepositoryToken(Medicament));
    cacheManager = module.get<Cache>(CACHE_MANAGER);
  });

  it('Pagination cursor-based fonctionne avec cursor', async () => {
    const cursor = '10';
    const limit = 20;
    const expectedResult = {
      data: [],
      nextCursor: '5',
      hasMore: true,
      limit: 20,
    };

    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
    };

    (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(mockQueryBuilder);
    (cursorPaginationService.paginate as jest.Mock).mockResolvedValue(expectedResult);

    const result = await pharmacieService.getMedicaments(userId, 1, limit, undefined, cursor);

    expect(cursorPaginationService.paginate).toHaveBeenCalledWith(
      mockQueryBuilder,
      cursor,
      limit,
      'id',
      'DESC',
    );
    expect(result).toEqual(expectedResult);
  });

  it('Pagination offset (fallback) fonctionne sans cursor', async () => {
    const limit = 20;
    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(mockQueryBuilder);

    await pharmacieService.getMedicaments(userId, 1, limit);

    expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
    expect(mockQueryBuilder.take).toHaveBeenCalledWith(limit);
    expect(cursorPaginationService.paginate).not.toHaveBeenCalled();
  });
});

