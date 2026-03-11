import { Test, TestingModule } from '@nestjs/testing';
import { Repository } from 'typeorm';
import { Logger } from '@nestjs/common';
import { BaseService } from './base.service';
import { SortOrder } from '../dto/pagination-query.dto';

// Entity de test
class TestEntity {
  id!: number;
  name!: string;
  createdAt!: Date;

  constructor(partial: Partial<TestEntity> = {}) {
    Object.assign(this, partial);
  }
}

// Implémentation concrète pour les tests
class TestService extends BaseService<TestEntity> {
  protected readonly logger = new Logger(TestService.name);

  constructor(repository: Repository<TestEntity>) {
    super(repository, new Logger(TestService.name), 'TestEntity');
  }
}

describe('BaseService', () => {
  let service: TestService;
  let repository: Repository<TestEntity>;

  beforeEach(async () => {
    const mockRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      findAndCount: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TestService,
        {
          provide: 'TestEntityRepository',
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = new TestService(
      mockRepository as unknown as Repository<TestEntity>,
    );
    repository = mockRepository as unknown as Repository<TestEntity>;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOneById', () => {
    it('should return an entity if found', async () => {
      const mockEntity = new TestEntity({ id: 1, name: 'Test' });
      jest.spyOn(repository, 'findOne').mockResolvedValue(mockEntity);

      const result = await service.findOneById(1);
      expect(result).toEqual(mockEntity);
    });

    it('should throw NotFoundException if entity not found', async () => {
      jest.spyOn(repository, 'findOne').mockResolvedValue(null);

      await expect(service.findOneById(1)).rejects.toThrow(
        'TestEntity with id 1 not found',
      );
    });
  });

  describe('create', () => {
    it('should create and return a new entity', async () => {
      const createDto = { name: 'New Test' };
      const mockEntity = new TestEntity({ id: 1, ...createDto });

      jest.spyOn(repository, 'create').mockReturnValue(mockEntity);
      jest.spyOn(repository, 'save').mockResolvedValue(mockEntity);

      const result = await service.create(createDto);
      expect(result).toEqual(mockEntity);
    });

    it('should throw an error on save error', async () => {
      jest.spyOn(repository, 'save').mockRejectedValue(new Error('DB Error'));

      await expect(service.create({ name: 'Test' })).rejects.toThrow(
        'DB Error',
      );
    });
  });

  describe('paginate', () => {
    it('should return paginated results', async () => {
      const mockItems = [
        new TestEntity({ id: 1, name: 'Test 1' }),
        new TestEntity({ id: 2, name: 'Test 2' }),
      ];
      const mockTotal = 10;

      jest
        .spyOn(repository, 'findAndCount')
        .mockResolvedValue([mockItems, mockTotal]);

      const result = await service['paginate'](
        {
          where: { name: 'Test' },
          order: { createdAt: 'DESC' },
        },
        { page: 1, limit: 2, sort: SortOrder.DESC },
      );

      expect(result).toEqual({
        data: mockItems,
        meta: {
          total: mockTotal,
          page: 1,
          limit: 2,
          totalPages: 5,
        },
      });
    });

    it('should handle empty results', async () => {
      jest.spyOn(repository, 'findAndCount').mockResolvedValue([[], 0]);

      const result = await service['paginate']({}, { page: 1, limit: 10 });

      expect(result).toEqual({
        data: [],
        meta: {
          total: 0,
          page: 1,
          limit: 10,
          totalPages: 0,
        },
      });
    });
  });

  describe('buildOrder', () => {
    it('should build correct order object', () => {
      const result = service['buildOrder']('createdAt', SortOrder.DESC);
      expect(result).toEqual({ createdAt: SortOrder.DESC });
    });

    it('should use DESC as default sort order', () => {
      const result = service['buildOrder']('createdAt');
      expect(result).toEqual({ createdAt: SortOrder.DESC });
    });
  });

  describe('buildWhere', () => {
    it('should build where clause excluding null and undefined values', () => {
      const conditions = {
        name: 'Test',
        id: undefined,
        createdAt: null,
      };

      const result = service['buildWhere'](conditions);
      expect(result).toEqual(conditions);
    });

    it('should handle empty conditions', () => {
      const result = service['buildWhere']({});
      expect(result).toEqual({});
    });
  });

  describe('buildWhereClause', () => {
    it('should build where clause excluding null and undefined values', () => {
      const conditions = {
        name: 'Test',
        id: undefined,
        createdAt: null,
      };

      const result = service['buildWhereClause'](conditions);
      expect(result).toEqual({ name: 'Test' });
    });

    it('should handle empty conditions', () => {
      const result = service['buildWhereClause']({});
      expect(result).toEqual({});
    });
  });
});
