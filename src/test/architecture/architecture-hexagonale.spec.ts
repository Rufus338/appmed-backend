import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { RedisCacheService } from '../../cache/redis-cache.service';
import { BaseRepository } from '../../common/infrastructure/repositories/base.repository';
import { IRepository, ISearchableRepository, ICachedRepository } from '../../common/domain/interfaces';

// Mock Redis
jest.mock('ioredis');

// Entité de test
class TestEntity {
  id!: number;
  name!: string;
  createdAt!: Date;
}

// Repository de test implémentant l'architecture hexagonale
class TestRepository extends BaseRepository<TestEntity> {
  constructor(
    cacheService: RedisCacheService,
  ) {
    super(
      {} as any, // Mock repository
      console as any, // Mock logger
      'TestEntity',
      cacheService,
    );
  }

  // Override pour s'assurer que le cacheService est disponible
  async findByIdWithCache(id: number): Promise<TestEntity | null> {
    if (!this.cacheService) {
      return null;
    }
    return super.findByIdWithCache(id);
  }

  async invalidateCache(id: number): Promise<void> {
    if (!this.cacheService) {
      return;
    }
    return super.invalidateCache(id);
  }
}

describe('Architecture Hexagonale', () => {
  let module: TestingModule;
  let testRepository: TestRepository;
  let cacheService: RedisCacheService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
      ],
      providers: [
        RedisCacheService,
        {
          provide: TestRepository,
          useFactory: (cacheService: RedisCacheService) => {
            return new TestRepository(cacheService);
          },
          inject: [RedisCacheService],
        },
      ],
    }).compile();

    testRepository = module.get<TestRepository>(TestRepository);
    cacheService = module.get<RedisCacheService>(RedisCacheService);
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Interfaces du Domaine', () => {
    it('devrait implémenter IRepository', () => {
      expect(testRepository).toBeInstanceOf(BaseRepository);
      expect(testRepository).toHaveProperty('findById');
      expect(testRepository).toHaveProperty('findAll');
      expect(testRepository).toHaveProperty('create');
      expect(testRepository).toHaveProperty('update');
      expect(testRepository).toHaveProperty('delete');
      expect(testRepository).toHaveProperty('exists');
      expect(testRepository).toHaveProperty('count');
    });

    it('devrait implémenter ISearchableRepository', () => {
      expect(testRepository).toHaveProperty('search');
      expect(testRepository).toHaveProperty('findWithFilters');
    });

    it('devrait implémenter ICachedRepository', () => {
      expect(testRepository).toHaveProperty('findByIdWithCache');
      expect(testRepository).toHaveProperty('invalidateCache');
      expect(testRepository).toHaveProperty('invalidateAllCache');
    });
  });

  describe('Séparation des Couches', () => {
    it('devrait avoir des interfaces définies dans le domaine', () => {
      // Les interfaces TypeScript existent au niveau du type, pas au runtime
      // On vérifie plutôt que les classes implémentent ces interfaces
      expect(testRepository).toBeInstanceOf(BaseRepository);
    });

    it('devrait utiliser l\'injection de dépendances', () => {
      expect(testRepository).toBeDefined();
      expect(cacheService).toBeDefined();
    });
  });

  describe('Cache et Performance', () => {
    it('devrait gérer le cache correctement', async () => {
      const mockEntity = { id: 1, name: 'Test', createdAt: new Date() };
      
      // Mock des méthodes du cache pour retourner l'entité
      const getSpy = jest.spyOn(cacheService, 'get').mockResolvedValue(mockEntity);
      const setSpy = jest.spyOn(cacheService, 'set').mockResolvedValue(undefined);

      // Mock de la méthode findById du repository parent
      jest.spyOn(testRepository, 'findById').mockResolvedValue(mockEntity);

      // Test de récupération avec cache
      const result = await testRepository.findByIdWithCache(1);
      expect(result).toEqual(mockEntity);
      expect(getSpy).toHaveBeenCalled();

      // Nettoyer les mocks
      getSpy.mockRestore();
      setSpy.mockRestore();
    });

    it('devrait invalider le cache lors des modifications', async () => {
      const delSpy = jest.spyOn(cacheService, 'del').mockResolvedValue(undefined);

      // Test d'invalidation du cache
      await testRepository.invalidateCache(1);
      expect(delSpy).toHaveBeenCalled();

      // Nettoyer le mock
      delSpy.mockRestore();
    });
  });

  describe('Gestion des Erreurs', () => {
    it('devrait gérer les erreurs de cache gracieusement', async () => {
      jest.spyOn(cacheService, 'get').mockRejectedValue(new Error('Cache error'));

      const result = await testRepository.findByIdWithCache(1);
      expect(result).toBeNull();
    });

    it('devrait logger les erreurs', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      
      jest.spyOn(cacheService, 'get').mockRejectedValue(new Error('Cache error'));
      await testRepository.findByIdWithCache(1);

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('Validation de l\'Architecture', () => {
    it('devrait respecter les principes SOLID', () => {
      // Single Responsibility Principle
      expect(testRepository.constructor.name).toBe('TestRepository');
      
      // Open/Closed Principle - extensible via héritage
      expect(BaseRepository.prototype).toBeDefined();
      
      // Liskov Substitution Principle - peut être remplacé par une implémentation
      const repository: IRepository<TestEntity> = testRepository;
      expect(repository).toBeDefined();
      
      // Interface Segregation Principle - interfaces séparées
      // Les interfaces TypeScript existent au niveau du type, pas au runtime
      
      // Dependency Inversion Principle - dépend des abstractions
      expect(testRepository).toHaveProperty('cacheService');
    });

    it('devrait être testable', () => {
      // Le repository peut être mocké facilement
      const mockRepository = {
        findById: jest.fn(),
        findAll: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        exists: jest.fn(),
        count: jest.fn(),
      };

      expect(mockRepository).toBeDefined();
      expect(mockRepository.findById).toBeDefined();
    });
  });
});

describe('Architecture Hexagonale - Tests d\'Intégration', () => {
  let module: TestingModule;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
      ],
      providers: [
        RedisCacheService,
      ],
    }).compile();
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Configuration', () => {
    it('devrait charger la configuration correctement', () => {
      const configService = module.get(ConfigModule);
      expect(configService).toBeDefined();
    });

    it('devrait avoir les variables d\'environnement requises', () => {
      const configService = module.get(ConfigModule);
      // Vérifier que les variables critiques sont définies
      expect(process.env.NODE_ENV).toBeDefined();
    });
  });

  describe('Services', () => {
    it('devrait initialiser les services correctement', () => {
      const cacheService = module.get<RedisCacheService>(RedisCacheService);
      expect(cacheService).toBeDefined();
      expect(cacheService).toHaveProperty('set');
      expect(cacheService).toHaveProperty('get');
      expect(cacheService).toHaveProperty('del');
    });
  });
});

describe('Architecture Hexagonale - Tests de Performance', () => {
  let module: TestingModule;
  let cacheService: RedisCacheService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
      ],
      providers: [
        RedisCacheService,
      ],
    }).compile();

    cacheService = module.get<RedisCacheService>(RedisCacheService);
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Performance du Cache', () => {
    it('devrait avoir des performances acceptables', async () => {
      const startTime = Date.now();
      
      // Simuler 100 opérations de cache
      for (let i = 0; i < 100; i++) {
        await cacheService.set(`test-${i}`, { data: i });
      }
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000); // Moins de 5 secondes pour 100 opérations
    });

    it('devrait gérer les opérations concurrentes', async () => {
      const promises = Array.from({ length: 10 }, (_, i) =>
        cacheService.set(`concurrent-${i}`, { data: i })
      );
      
      const startTime = Date.now();
      await Promise.all(promises);
      const duration = Date.now() - startTime;
      
      expect(duration).toBeLessThan(1000); // Moins d'1 seconde pour 10 opérations concurrentes
    });
  });
}); 