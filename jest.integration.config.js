/** @type {import('ts-jest').JestConfigWithTsJest} **/
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  
  // Modules and paths
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testMatch: ['**/*.integration.spec.ts', '**/test/integration/**/*.spec.ts'],
  
  // Transform configuration with ts-jest options
  transform: {
    '^.+\\.(t|j)s$': ['ts-jest', {
      tsconfig: {
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
      },
    }],
  },

  // Coverage configuration - disabled for integration tests
  collectCoverage: false,
  
  // Test setup and teardown
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@test/(.*)$': '<rootDir>/test/$1',
    '^@common/(.*)$': '<rootDir>/src/common/$1',
    '^@config/(.*)$': '<rootDir>/src/config/$1',
  },

  // Test timeout for async operations - longer for integration tests
  testTimeout: 60000,

  // Parallel execution for faster tests
  maxWorkers: 1, // Reduced for integration tests to avoid database conflicts

  // Cache configuration
  cache: false, // Disabled for integration tests

  // Error handling
  bail: false,
  verbose: true,

  // Watch mode configuration
  watchPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/coverage/',
    '<rootDir>/.git/',
  ],

  // Test patterns and ignore patterns
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/dist/',
    '<rootDir>/coverage/',
  ],

  // Mock configuration - Enhanced for memory leak prevention
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,

  // Performance monitoring - Disabled to prevent false positives
  detectOpenHandles: false,
  detectLeaks: false,

  // Error reporting
  errorOnDeprecated: true,

  // Memory management
  maxConcurrency: 1, // Reduced for integration tests

  // Transform ignore patterns
  transformIgnorePatterns: ['node_modules/(?!(.*\\.mjs$))'],

  // Custom environment variables for tests
  testEnvironmentOptions: {
    NODE_ENV: 'test',
  },

  // Global setup for integration tests
  globalSetup: '<rootDir>/test/global-setup.ts',
  globalTeardown: '<rootDir>/test/global-teardown.ts',
}; 