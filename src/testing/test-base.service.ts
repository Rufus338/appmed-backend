import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

export interface MockRepository<T> {
  find: jest.MockedFunction<any>;
  findOne: jest.MockedFunction<any>;
  findOneBy: jest.MockedFunction<any>;
  save: jest.MockedFunction<any>;
  create: jest.MockedFunction<any>;
  update: jest.MockedFunction<any>;
  delete: jest.MockedFunction<any>;
  remove: jest.MockedFunction<any>;
  count: jest.MockedFunction<any>;
  createQueryBuilder: jest.MockedFunction<any>;
}

export interface TestDataBuilder<T> {
  build(): T;
  with(overrides: Partial<T>): TestDataBuilder<T>;
  buildMany(count: number): T[];
}

export abstract class TestBase {
  protected module: TestingModule = null as any;
  protected mockConfigService: Partial<ConfigService> = {};
  protected mockCacheManager: Partial<Cache> = {};
  protected mockDataSource: Partial<DataSource> = {};
  protected mockLogger: Partial<Logger> = {};

  protected setUp(): void {
    this.mockConfigService = {
      get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
        const config: Record<string, any> = {
          NODE_ENV: 'test',
          JWT_SECRET: 'test-secret',
          ENCRYPTION_KEY: 'test-encryption-key',
          ENCRYPTION_SALT: 'test-encryption-salt',
          ENCRYPTION_KEY_VERSION: 'test-v1',
          REDIS_HOST: 'localhost',
          REDIS_PORT: 6379,
          DATABASE_HOST: 'localhost',
          DATABASE_PORT: 5432,
          DATABASE_NAME: 'mediqora_db',
        };
        return config[key] || defaultValue;
      }),
    };

    this.mockCacheManager = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
    };

    this.mockDataSource = {
      createQueryRunner: jest.fn().mockReturnValue({
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        manager: {
          save: jest.fn(),
          find: jest.fn(),
          findOne: jest.fn(),
        },
      }),
    };

    this.mockLogger = {
      log: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
      verbose: jest.fn(),
    };
  }

  protected createMockRepository<T>(): MockRepository<T> {
    const mockQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      having: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      getOne: jest.fn(),
      getMany: jest.fn(),
      getManyAndCount: jest.fn(),
      getCount: jest.fn(),
      getRawOne: jest.fn(),
      getRawMany: jest.fn(),
      execute: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
    };

    return {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      remove: jest.fn(),
      count: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
    };
  }

  protected async createTestingModule(
    providers: any[] = [],
  ): Promise<TestingModule> {
    const module = Test.createTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: this.mockConfigService,
        },
        {
          provide: CACHE_MANAGER,
          useValue: this.mockCacheManager,
        },
        {
          provide: DataSource,
          useValue: this.mockDataSource,
        },
        ...providers,
      ],
    });

    return module.compile();
  }

  protected mockRepositoryProvider<T>(entity: any): any {
    return {
      provide: getRepositoryToken(entity),
      useValue: this.createMockRepository<T>(),
    };
  }

  protected tearDown(): void {
    jest.clearAllMocks();
    jest.resetAllMocks();
  }
}

/**
 * Generic Test Data Builder
 */
export class GenericTestDataBuilder<T> implements TestDataBuilder<T> {
  private data: Partial<T> = {};

  constructor(private factory: () => T) {}

  build(): T {
    const base = this.factory();
    return { ...base, ...this.data };
  }

  with(overrides: Partial<T>): TestDataBuilder<T> {
    this.data = { ...this.data, ...overrides };
    return this;
  }

  buildMany(count: number): T[] {
    return Array.from({ length: count }, () => this.build());
  }
}

/**
 * Test factories for common entities
 */
export class TestDataFactory {
  static user() {
    return new GenericTestDataBuilder(() => ({
      id: 1,
      username: 'test-user',
      email: 'test@example.com',
      hashedPassword: 'hashed-password',
      role: 'USER',
      country: 'CD',
      city: 'Kinshasa',
      emailVerified: true,
      isActive: true,
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }

  static patient() {
    return new GenericTestDataBuilder(() => ({
      id: 1,
      firstName: 'Jean',
      lastName: 'Mutombo',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+243900000000',
      address: 'Kinshasa',
      isArchived: false,
      userId: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }

  static staff() {
    return new GenericTestDataBuilder(() => ({
      id: 1,
      nom: 'Dr. Test',
      email: 'doctor@test.com',
      password: 'hashed-password',
      role: 'MEDECIN',
      userId: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }

  static consultation() {
    return new GenericTestDataBuilder(() => ({
      id: 1,
      patientId: 1,
      userId: 1,
      departement: 'MEDECINE_INTERNE',
      nomMedecin: 'Dr. Test',
      plaintesPrincipales: 'Mal de tête',
      isValidated: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }

  static examen() {
    return new GenericTestDataBuilder(() => ({
      id: 1,
      consultationId: 1,
      type: 'LABO',
      nature: 'Hématologie',
      elementRecherche: 'CRP',
      isValidated: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }
}

/**
 * Test utilities
 */
export class TestUtils {
  static async flushPromises(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }

  static expectToHaveBeenCalledWithPartial(
    mockFn: jest.MockedFunction<any>,
    expectedPartial: any,
  ): void {
    const calls = mockFn.mock.calls;
    const matchingCall = calls.find((call: any[]) =>
      call.some((arg: any) => this.isPartialMatch(arg, expectedPartial)),
    );

    expect(matchingCall).toBeDefined();
  }

  private static isPartialMatch(actual: any, expected: any): boolean {
    if (typeof expected !== 'object' || expected === null) {
      return actual === expected;
    }

    return Object.keys(expected).every((key) =>
      this.isPartialMatch(actual[key], expected[key]),
    );
  }

  static createMockResponse() {
    return {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
      header: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
    };
  }

  static createMockRequest(overrides: any = {}) {
    return {
      params: {},
      query: {},
      body: {},
      headers: {},
      user: null,
      staff: null,
      ip: '127.0.0.1',
      method: 'GET',
      url: '/test',
      ...overrides,
    };
  }

  static expectValidationError(
    result: any,
    field: string,
    message?: string,
  ): void {
    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error.type).toBe('VALIDATION_ERROR');

    if (message) {
      expect(result.error.message).toContain(message);
    }

    if (field) {
      expect(result.error.details).toBeDefined();
      expect(result.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: expect.stringContaining(field),
          }),
        ]),
      );
    }
  }

  static expectBusinessError(
    result: any,
    code: string,
    message?: string,
  ): void {
    expect(result).toBeDefined();
    expect(result.error).toBeDefined();
    expect(result.error.type).toBe('BUSINESS_ERROR');
    expect(result.error.code).toBe(code);

    if (message) {
      expect(result.error.message).toContain(message);
    }
  }
}
