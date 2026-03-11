/** @type {import('ts-jest').JestConfigWithTsJest} **/
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',

  // Modules and paths
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },

  // Coverage configuration for high-quality testing
  collectCoverage: true,
  collectCoverageFrom: [
    'src/**/*.{ts,js}',
    '!src/**/*.spec.ts',
    '!src/**/*.e2e-spec.ts',
    '!src/**/*.integration.spec.ts',
    '!src/main.ts',
    '!src/instrument.ts',
    '!src/data-source*.{ts,js}',
    '!src/migrations/**',
    '!src/**/*.module.ts',
    '!src/**/*.interface.ts',
    '!src/**/*.dto.ts',
    '!src/**/*.entity.ts',
    '!src/**/*.enum.ts',
    '!src/**/*.constants.ts',
    '!src/**/index.ts',
    '!src/config/**',
    '!src/test/**',
    '!src/testing/**',
  ],

  // Strict coverage thresholds for production-ready code
  coverageThreshold: {
    global: {
      branches: 85,
      functions: 85,
      lines: 85,
      statements: 85,
    },
  },

  // Coverage reporters
  coverageReporters: ['text', 'text-summary', 'lcov', 'html', 'json', 'clover'],

  coverageDirectory: 'coverage',

  // Test setup and teardown
  setupFilesAfterEnv: ['<rootDir>/src/test/jest.setup.ts'],

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@test/(.*)$': '<rootDir>/test/$1',
    '^@common/(.*)$': '<rootDir>/src/common/$1',
    '^@config/(.*)$': '<rootDir>/src/config/$1',
  },

  // Test timeout for async operations
  testTimeout: 30000,

  // Parallel execution for faster tests
  maxWorkers: '50%',

  // Cache configuration
  cache: true,
  cacheDirectory: '<rootDir>/.jest-cache',

  // Error handling
  bail: false, // Continue running tests even if some fail
  verbose: true,

  // Watch mode configuration
  watchPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/coverage/',
    '<rootDir>/.git/',
  ],

  // Global test configuration
  globals: {
    'ts-jest': {
      tsconfig: 'tsconfig.json'
    },
  },

  // Test patterns and ignore patterns
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/coverage/',
  ],

  // Mock configuration
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,

  // Performance monitoring
  detectOpenHandles: true,
  detectLeaks: true,

  // Error reporting
  errorOnDeprecated: true,
}; 