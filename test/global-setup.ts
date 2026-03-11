import { config } from 'dotenv';

export default async () => {
  // Charger les variables d'environnement pour les tests
  config({ path: '.env.test' });

  // Configuration des variables d'environnement pour les tests d'intégration
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret-for-integration-tests';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-integration-tests';
  process.env.JWT_EXPIRATION_TIME = '15m';
  process.env.JWT_REFRESH_EXPIRATION_TIME = '7d';
  process.env.DATABASE_URL = 'sqlite::memory:';

  console.log('🚀 Global setup completed for integration tests');
};
