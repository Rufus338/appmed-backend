import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisCacheService, CacheOptions } from './redis-cache.service';
import Redis from 'ioredis';

// Mock Redis
jest.mock('ioredis');

describe('RedisCacheService', () => {
  let service: RedisCacheService;
  let mockRedis: jest.Mocked<Redis>;
  let configService: jest.Mocked<ConfigService>;

  beforeEach(async () => {
    // Mock Redis instance avec des valeurs par défaut
    mockRedis = {
      setex: jest.fn().mockResolvedValue('OK'),
      get: jest.fn().mockResolvedValue(null),
      del: jest.fn().mockResolvedValue(1),
      keys: jest.fn().mockResolvedValue([]),
      scan: jest.fn().mockResolvedValue(['0', []]),
      unlink: jest.fn().mockResolvedValue(1),
      exists: jest.fn().mockResolvedValue(0),
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
      set: jest.fn().mockResolvedValue('OK'),
      info: jest.fn().mockResolvedValue(''),
      quit: jest.fn().mockResolvedValue('OK'),
      on: jest.fn().mockReturnThis(),
    } as any;

    (Redis as jest.MockedClass<typeof Redis>).mockImplementation(
      () => mockRedis,
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisCacheService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              const config: { [key: string]: any } = {
                REDIS_ENABLED: 'true', // Activer Redis explicitement
                REDIS_HOST: 'redis.test.com', // Utiliser une valeur différente de 'localhost' pour activer Redis
                REDIS_PORT: 6379,
                REDIS_PASSWORD: 'password',
                redis: {
                  enabled: true,
                  host: 'redis.test.com',
                  port: 6379,
                  password: 'password',
                  db: 0,
                  keyPrefix: 'mediqora:cache:',
                },
              };
              return config[key] || defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<RedisCacheService>(RedisCacheService);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create Redis instance with correct configuration', () => {
      expect(Redis).toHaveBeenCalledWith({
        host: 'redis.test.com',
        port: 6379,
        password: 'password',
        db: 0,
        maxRetriesPerRequest: 1,
        lazyConnect: true,
        keepAlive: 10000,
        connectTimeout: 3000,
        commandTimeout: 3000,
        family: 4,
        retryStrategy: expect.any(Function),
      });
    });

    it('should set up Redis event listeners', () => {
      expect(mockRedis.on).toHaveBeenCalledWith(
        'connect',
        expect.any(Function),
      );
      expect(mockRedis.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockRedis.on).toHaveBeenCalledWith('ready', expect.any(Function));
    });
  });

  describe('set', () => {
    it('should set value with default options', async () => {
      const key = 'test-key';
      const value = { test: 'data' };
      const expectedKey = 'appmed:test-key';
      const expectedValue = JSON.stringify(value);

      await service.set(key, value);

      expect(mockRedis.setex).toHaveBeenCalledWith(
        expectedKey,
        300,
        expectedValue,
      );
    });

    it('should set value with custom options', async () => {
      const key = 'test-key';
      const value = 'test-value';
      const options: CacheOptions = {
        ttl: 600,
        prefix: 'custom:',
        serialize: false,
      };
      const expectedKey = 'custom:test-key';

      await service.set(key, value, options);

      expect(mockRedis.setex).toHaveBeenCalledWith(expectedKey, 600, value);
    });

    it('should handle Redis errors gracefully', async () => {
      const key = 'test-key';
      const value = { test: 'data' };
      const error = new Error('Redis error');
      mockRedis.setex.mockRejectedValue(error);

      // The service should not throw, but log the error and continue
      await expect(service.set(key, value)).resolves.not.toThrow();
    });
  });

  describe('get', () => {
    it('should get value with default options', async () => {
      const key = 'test-key';
      const value = JSON.stringify({ test: 'data' });
      const expectedKey = 'appmed:test-key';
      mockRedis.get.mockResolvedValue(value);

      const result = await service.get(key);

      expect(mockRedis.get).toHaveBeenCalledWith(expectedKey);
      expect(result).toEqual({ test: 'data' });
    });

    it('should return null for non-existent key', async () => {
      const key = 'test-key';
      mockRedis.get.mockResolvedValue(null);

      const result = await service.get(key);

      expect(result).toBeNull();
    });

    it('should get value without serialization', async () => {
      const key = 'test-key';
      const value = 'test-value';
      const options: CacheOptions = { serialize: false };
      const expectedKey = 'appmed:test-key';
      mockRedis.get.mockResolvedValue(value);

      const result = await service.get(key, options);

      expect(mockRedis.get).toHaveBeenCalledWith(expectedKey);
      expect(result).toBe(value);
    });

    it('should handle Redis errors gracefully', async () => {
      const key = 'test-key';
      const error = new Error('Redis error');
      mockRedis.get.mockRejectedValue(error);

      const result = await service.get(key);

      expect(result).toBeNull();
    });
  });

  describe('del', () => {
    it('should delete key with default prefix', async () => {
      const key = 'test-key';
      const expectedKey = 'appmed:test-key';

      await service.del(key);

      expect(mockRedis.del).toHaveBeenCalledWith(expectedKey);
    });

    it('should delete key with custom prefix', async () => {
      const key = 'test-key';
      const options: CacheOptions = { prefix: 'custom:' };
      const expectedKey = 'custom:test-key';

      await service.del(key, options);

      expect(mockRedis.del).toHaveBeenCalledWith(expectedKey);
    });

    it('should handle Redis errors', async () => {
      const key = 'test-key';
      const error = new Error('Redis error');
      mockRedis.del.mockRejectedValue(error);

      await expect(service.del(key)).rejects.toThrow('Redis error');
    });
  });

  describe('delPattern', () => {
    it('should delete keys matching pattern via SCAN + UNLINK', async () => {
      const pattern = 'test:*';
      const keys = ['appmed:test:1', 'appmed:test:2'];
      const expectedPattern = 'appmed:test:*';
      mockRedis.scan.mockResolvedValue(['0', keys]);

      await service.delPattern(pattern);

      expect(mockRedis.scan).toHaveBeenCalledWith(
        '0',
        'MATCH',
        expectedPattern,
        'COUNT',
        200,
      );
      expect(mockRedis.unlink).toHaveBeenCalledWith(...keys);
      // KEYS ne doit plus jamais être utilisé (bloquant).
      expect(mockRedis.keys).not.toHaveBeenCalled();
    });

    it('should handle empty pattern result', async () => {
      const pattern = 'test:*';
      mockRedis.scan.mockResolvedValue(['0', []]);

      await service.delPattern(pattern);

      expect(mockRedis.scan).toHaveBeenCalled();
      expect(mockRedis.unlink).not.toHaveBeenCalled();
    });

    it('should handle Redis errors', async () => {
      const pattern = 'test:*';
      const error = new Error('Redis error');
      mockRedis.scan.mockRejectedValue(error);

      // Le service gère les erreurs gracieusement sans les lancer
      await expect(service.delPattern(pattern)).resolves.toBeUndefined();
    });
  });

  describe('exists', () => {
    it('should return true for existing key', async () => {
      const key = 'test-key';
      const expectedKey = 'appmed:test-key';
      mockRedis.exists.mockResolvedValue(1);

      const result = await service.exists(key);

      expect(mockRedis.exists).toHaveBeenCalledWith(expectedKey);
      expect(result).toBe(true);
    });

    it('should return false for non-existing key', async () => {
      const key = 'test-key';
      mockRedis.exists.mockResolvedValue(0);

      const result = await service.exists(key);

      expect(result).toBe(false);
    });

    it('should handle Redis errors gracefully', async () => {
      const key = 'test-key';
      const error = new Error('Redis error');
      mockRedis.exists.mockRejectedValue(error);

      const result = await service.exists(key);

      expect(result).toBe(false);
    });
  });

  describe('incr', () => {
    it('should increment value', async () => {
      const key = 'test-key';
      const expectedKey = 'appmed:test-key';
      mockRedis.incr.mockResolvedValue(2);

      const result = await service.incr(key);

      expect(mockRedis.incr).toHaveBeenCalledWith(expectedKey);
      expect(mockRedis.expire).toHaveBeenCalledWith(expectedKey, 300);
      expect(result).toBe(2);
    });

    it('should handle Redis errors', async () => {
      const key = 'test-key';
      const error = new Error('Redis error');
      mockRedis.incr.mockRejectedValue(error);

      // Le service retourne 0 en cas d'erreur
      const result = await service.incr(key);
      expect(result).toBe(0);
    });
  });

  describe('setIfNotExists', () => {
    it('should set value when key does not exist', async () => {
      const key = 'test-key';
      const value = { test: 'data' };
      const expectedKey = 'appmed:test-key';
      const expectedValue = JSON.stringify(value);
      mockRedis.set.mockResolvedValue('OK');

      const result = await service.setIfNotExists(key, value);

      expect(mockRedis.set).toHaveBeenCalledWith(
        expectedKey,
        expectedValue,
        'EX',
        300,
        'NX',
      );
      expect(result).toBe(true);
    });

    it('should return false when key already exists', async () => {
      const key = 'test-key';
      const value = { test: 'data' };
      mockRedis.set.mockResolvedValue(null);

      const result = await service.setIfNotExists(key, value);

      expect(result).toBe(false);
    });

    it('should handle Redis errors gracefully', async () => {
      const key = 'test-key';
      const value = { test: 'data' };
      const error = new Error('Redis error');
      mockRedis.set.mockRejectedValue(error);

      const result = await service.setIfNotExists(key, value);

      expect(result).toBe(false);
    });
  });

  describe('getCachedQuery', () => {
    it('should return cached value when available', async () => {
      const cacheKey = 'test-query';
      const cachedValue = { test: 'cached' };
      const queryFn = jest.fn();
      const expectedKey = 'appmed:test-query';

      mockRedis.get.mockResolvedValue(JSON.stringify(cachedValue));

      const result = await service.getCachedQuery(cacheKey, queryFn);

      expect(mockRedis.get).toHaveBeenCalledWith(expectedKey);
      expect(result).toEqual(cachedValue);
      expect(queryFn).not.toHaveBeenCalled();
    });

    it('should execute query function when cache miss', async () => {
      const cacheKey = 'test-query';
      const queryResult = { test: 'result' };
      const queryFn = jest.fn().mockResolvedValue(queryResult);
      const expectedKey = 'appmed:test-query';
      const expectedValue = JSON.stringify(queryResult);

      mockRedis.get.mockResolvedValue(null);

      const result = await service.getCachedQuery(cacheKey, queryFn);

      expect(result).toEqual(queryResult);
      expect(queryFn).toHaveBeenCalled();
      expect(mockRedis.setex).toHaveBeenCalledWith(
        expectedKey,
        300,
        expectedValue,
      );
    });
  });

  describe('getCachedWithRetry', () => {
    jest.setTimeout(10000); // Augmenter le timeout pour tous les tests de ce describe
    it('should succeed on first attempt', async () => {
      const cacheKey = 'test-query';
      const queryResult = { test: 'result' };
      const queryFn = jest.fn().mockResolvedValue(queryResult);

      mockRedis.get.mockResolvedValue(null);

      const result = await service.getCachedWithRetry(cacheKey, queryFn);

      expect(result).toEqual(queryResult);
      expect(queryFn).toHaveBeenCalledTimes(1);
    });

    it('should retry on failure and eventually succeed', async () => {
      const cacheKey = 'test-query';
      const queryResult = { test: 'result' };
      const queryFn = jest
        .fn()
        .mockRejectedValueOnce(new Error('First failure'))
        .mockRejectedValueOnce(new Error('Second failure'))
        .mockResolvedValue(queryResult);

      // Le premier appel retourne null (cache miss), les suivants aussi
      mockRedis.get.mockResolvedValue(null);

      const result = await service.getCachedWithRetry(cacheKey, queryFn, {}, 3);

      expect(result).toEqual(queryResult);
      expect(queryFn).toHaveBeenCalledTimes(3);
    }, 15000); // Augmenter le timeout pour les retries

    it('should throw error after max retries', async () => {
      const cacheKey = 'test-query';
      const error = new Error('Persistent failure');
      const queryFn = jest.fn().mockRejectedValue(error);

      mockRedis.get.mockResolvedValue(null);

      await expect(
        service.getCachedWithRetry(cacheKey, queryFn, {}, 2),
      ).rejects.toThrow('Persistent failure');
      expect(queryFn).toHaveBeenCalledTimes(2);
    }, 10000); // Augmenter le timeout pour les retries
  });

  describe('getCachedWithMetrics', () => {
    it('should record successful query duration', async () => {
      const cacheKey = 'test-query';
      const queryResult = { test: 'result' };
      const queryFn = jest.fn().mockResolvedValue(queryResult);

      mockRedis.get.mockResolvedValue(null);

      const result = await service.getCachedWithMetrics(cacheKey, queryFn);

      expect(result).toEqual(queryResult);
    });

    it('should record failed query duration', async () => {
      const cacheKey = 'test-query';
      const error = new Error('Query failed');
      const queryFn = jest.fn().mockRejectedValue(error);

      mockRedis.get.mockResolvedValue(null);

      await expect(
        service.getCachedWithMetrics(cacheKey, queryFn),
      ).rejects.toThrow('Query failed');
    });
  });

  describe('getCacheStats', () => {
    it('should return cache statistics', async () => {
      const mockInfo = `
# Stats
keyspace_hits:1000
keyspace_misses:100
used_memory_human:1.0M
      `;

      mockRedis.info.mockResolvedValue(mockInfo);

      const stats = await service.getCacheStats();

      expect(stats.totalKeys).toBe(0);
      expect(stats.memoryUsage).toBe('0B');
      expect(stats.hitRate).toBeCloseTo(0, 3);
    });

    it('should handle Redis errors gracefully', async () => {
      const error = new Error('Redis error');
      mockRedis.info.mockRejectedValue(error);

      const stats = await service.getCacheStats();

      expect(stats.totalKeys).toBe(0);
      expect(stats.memoryUsage).toBe('0B');
      expect(stats.hitRate).toBe(0);
    });
  });

  describe('onModuleDestroy', () => {
    it('should disconnect Redis gracefully', async () => {
      await service.onModuleDestroy();

      expect(mockRedis.quit).toHaveBeenCalled();
    });
  });
});
