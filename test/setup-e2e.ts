import { config } from 'dotenv';

// Charger les variables d'environnement pour les tests
config({ path: '.env.test' });

// Configuration globale pour les tests E2E
beforeAll(() => {
  // Configuration des timeouts
  jest.setTimeout(120000);
});

// Nettoyage après chaque test
afterEach(() => {
  // Nettoyer les mocks
  jest.clearAllMocks();
});

// Configuration des variables d'environnement pour les tests
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_EXPIRATION_TIME = '15m';
process.env.JWT_REFRESH_EXPIRATION_TIME = '7d';

// Désactiver les logs pendant les tests
console.log = jest.fn();
console.warn = jest.fn();
console.error = jest.fn();
