import 'reflect-metadata';
import { config } from 'dotenv';
import { ObjectLiteral } from 'typeorm';

// Charger les variables d'environnement pour les tests
config({ path: '.env.test' });

// Configuration globale pour les tests
beforeAll(() => {
  // Configuration des timeouts
  jest.setTimeout(30000);
});

// Nettoyage après chaque test
afterEach(() => {
  // Nettoyer les mocks
  jest.clearAllMocks();
  jest.clearAllTimers();
  jest.restoreAllMocks();
});

// Configuration des variables d'environnement pour les tests
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-for-integration-tests';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-integration-tests';
process.env.JWT_EXPIRATION_TIME = '15m';
process.env.JWT_REFRESH_EXPIRATION_TIME = '7d';
process.env.DATABASE_URL = 'sqlite::memory:';
process.env.TYPEORM_SYNCHRONIZE = 'true';
process.env.TYPEORM_LOGGING = 'false';

// Mock global pour les logs
const originalConsole = { ...console };

beforeAll(() => {
  // Désactiver les logs pendant les tests sauf si DEBUG=true
  if (!process.env.DEBUG) {
    console.log = jest.fn();
    console.warn = jest.fn();
    console.error = jest.fn();
  }
});

afterAll(() => {
  // Restaurer les logs
  if (!process.env.DEBUG) {
    console.log = originalConsole.log;
    console.warn = originalConsole.warn;
    console.error = originalConsole.error;
  }

  // Nettoyage final
  jest.clearAllMocks();
  jest.clearAllTimers();
  jest.restoreAllMocks();
});

// Mock global pour les dates si nécessaire - Désactivé pour éviter les récursions
// const mockDate = new Date('2024-01-01T00:00:00.000Z');
// global.Date = class extends Date {
//   constructor(...args: any[]) {
//     super();
//     if (args.length === 0) {
//       return mockDate;
//     }
//     return new (Date as any)(...args);
//   }
//
//   static now() {
//     return mockDate.getTime();
//   }
// } as any;

// Mock Repository simple sans héritage
export const createMockRepository = <T extends ObjectLiteral>() => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findOneBy: jest.fn(),
  findOneOrFail: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  remove: jest.fn(),
  count: jest.fn(),
  findAndCount: jest.fn(),
  softDelete: jest.fn(),
  restore: jest.fn(),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    having: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
    getMany: jest.fn(),
    getManyAndCount: jest.fn(),
    getCount: jest.fn(),
    execute: jest.fn(),
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
  })),
  query: jest.fn(),
  manager: {
    transaction: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
});

// Mock pour JwtService amélioré
export const mockJwtService = {
  sign: jest.fn((payload: any, options?: any) => {
    // Valider les options pour éviter l'erreur "expiresIn"
    if (options && options.expiresIn === undefined) {
      options.expiresIn = '15m'; // Valeur par défaut
    }
    // Mock qui simule la signature JWT avec les bonnes options
    const mockToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    return mockToken;
  }),
  signAsync: jest.fn((payload: any, options?: any) => {
    const mockToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    return Promise.resolve(mockToken);
  }),
  verify: jest.fn((token: string) => {
    return { sub: '1234567890', name: 'John Doe', iat: 1516239022 };
  }),
  verifyAsync: jest.fn((token: string) => {
    return Promise.resolve({
      sub: '1234567890',
      name: 'John Doe',
      iat: 1516239022,
    });
  }),
  decode: jest.fn((token: string) => {
    return { sub: '1234567890', name: 'John Doe', iat: 1516239022 };
  }),
};

// Mock pour ConfigService
export const mockConfigService = {
  get: jest.fn((key: string) => {
    const config: Record<string, any> = {
      JWT_SECRET: 'test-jwt-secret-for-integration-tests',
      JWT_EXPIRES_IN: '15m',
      JWT_EXPIRATION_TIME: '15m',
      JWT_REFRESH_SECRET: 'test-refresh-secret-for-integration-tests',
      JWT_REFRESH_EXPIRES_IN: '7d',
      JWT_REFRESH_EXPIRATION_TIME: '7d',
      DATABASE_URL: 'sqlite::memory:',
      NODE_ENV: 'test',
      TYPEORM_SYNCHRONIZE: 'true',
      TYPEORM_LOGGING: 'false',
    };
    return config[key];
  }),
  getOrThrow: jest.fn((key: string) => {
    const config: Record<string, any> = {
      JWT_SECRET: 'test-jwt-secret-for-integration-tests',
      JWT_EXPIRES_IN: '15m',
      JWT_EXPIRATION_TIME: '15m',
      JWT_REFRESH_SECRET: 'test-refresh-secret-for-integration-tests',
      JWT_REFRESH_EXPIRES_IN: '7d',
      JWT_REFRESH_EXPIRATION_TIME: '7d',
      DATABASE_URL: 'sqlite::memory:',
      NODE_ENV: 'test',
      TYPEORM_SYNCHRONIZE: 'true',
      TYPEORM_LOGGING: 'false',
    };
    if (config[key] === undefined) {
      throw new Error(`Configuration key "${key}" not found`);
    }
    return config[key];
  }),
};

// Utilitaires de test
export const expectToThrow = async (
  fn: () => Promise<any>,
  errorType?: any,
) => {
  try {
    await fn();
    throw new Error('Expected function to throw');
  } catch (error) {
    if (errorType) {
      expect(error).toBeInstanceOf(errorType);
    }
    return error;
  }
};

// Mock pour les entités communes
export const createMockEntity = (overrides = {}) => ({
  id: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
  isDeleted: false,
  ...overrides,
});

// Mock pour les services de base
export const createMockService = (methods: string[] = []) => {
  const mockService: any = {};
  methods.forEach((method) => {
    mockService[method] = jest.fn();
  });
  return mockService;
};

// Mock pour les guards
export const createMockGuard = (shouldAllow = true) => ({
  canActivate: jest.fn().mockReturnValue(shouldAllow),
});

// Mock pour les interceptors
export const createMockInterceptor = () => ({
  intercept: jest.fn((context, next) => next.handle()),
});

// Helpers pour les tests d'authentification
export const createMockUser = (overrides = {}) => ({
  id: 1,
  username: 'testuser',
  email: 'test@example.com',
  hashedPassword: '$2b$10$hashedpassword',
  isActive: true,
  isDeleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

// Mock pour les patients
export const createMockPatient = (overrides = {}) => ({
  id: 1,
  firstName: 'John',
  lastName: 'Doe',
  dateOfBirth: new Date('1990-01-01'),
  gender: 'M',
  phone: '+1234567890',
  email: 'john.doe@example.com',
  userId: 1,
  isDeleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

// Mock pour les consultations
export const createMockConsultation = (overrides = {}) => ({
  id: 1,
  patientId: 1,
  userId: 1,
  motif: 'Consultation de routine',
  diagnostic: 'RAS',
  prescription: 'Repos',
  dateConsultation: new Date(),
  isDeleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

// Helper pour les réponses paginées
export const createMockPaginatedResponse = <T>(
  data: T[],
  total = data.length,
) => ({
  data,
  meta: {
    total,
    page: 1,
    limit: 10,
    totalPages: Math.ceil(total / 10),
  },
});

// Mock pour les erreurs communes
export const mockErrors = {
  notFound: new Error('Not found'),
  unauthorized: new Error('Unauthorized'),
  forbidden: new Error('Forbidden'),
  badRequest: new Error('Bad request'),
  internalServerError: new Error('Internal server error'),
};
