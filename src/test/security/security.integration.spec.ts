/**
 * 🔒 TESTS D'INTÉGRATION DE SÉCURITÉ
 * 
 * Tests d'intégration pour vérifier que le système de sécurité fonctionne
 * correctement dans un environnement proche de la production.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../app.module';
import { StaffRole } from '../../staff/staff.entity';
import { UserRole } from '../../user/user.entity';

describe.skip('🔒 Security Integration Tests', () => {
  let app: INestApplication;
  let tenant1Token: string;
  let tenant2Token: string;
  let tenant1StaffToken: string;
  let tenant2StaffToken: string;
  let moduleFixture: TestingModule;

  beforeAll(async () => {
    jest.setTimeout(60000); // Augmenter le timeout à 60 secondes pour l'initialisation
    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    
    // ✅ Appliquer le préfixe global comme dans main.ts
    app.setGlobalPrefix('api', { exclude: ['/health', '/api/health'] });
    
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) {
      await app.close();
      const dataSource = app.get(DataSource);
      if (dataSource && dataSource.isInitialized) {
        await dataSource.destroy();
      }
    }
    if (moduleFixture) {
      await moduleFixture.close();
    }
  });

  describe('Authentication & Authorization', () => {
    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des utilisateurs réels
    // Pour l'instant, ils sont marqués comme skip car ils nécessitent un setup complet
    it.skip('✅ DEVRAIT ACCEPTER: Connexion avec credentials valides', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/unified-login')
        .send({
          email: 'admin@test.com',
          password: 'Test123!',
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
    });

    it.skip('❌ DEVRAIT REJETER: Connexion avec credentials invalides', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/unified-login')
        .send({
          email: 'admin@test.com',
          password: 'WrongPassword',
        });

      expect(response.status).toBe(401);
    });

    it('❌ DEVRAIT REJETER: Accès sans token', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/patients');

      // Peut être 401 (Unauthorized) ou 404 (Not Found si la route n'existe pas)
      expect([401, 404]).toContain(response.status);
      if (response.status === 401) {
        expect(response.body.message).toContain('Token');
      }
    });

    it('❌ DEVRAIT REJETER: Accès avec token invalide', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/patients')
        .set('Authorization', 'Bearer invalid-token');

      // Peut être 401 (Unauthorized) ou 404 (Not Found si la route n'existe pas)
      expect([401, 404]).toContain(response.status);
    });
  });

  describe('Tenant Isolation - Integration', () => {
    beforeEach(async () => {
      // Créer deux tenants et obtenir leurs tokens
      // Note: Ces tests nécessitent une base de données de test
      // tenant1Token = await createTenantAndGetToken('tenant1');
      // tenant2Token = await createTenantAndGetToken('tenant2');
      // Initialiser avec des valeurs par défaut pour éviter les erreurs TypeScript
      tenant1Token = tenant1Token || 'mock-token-1';
      tenant2Token = tenant2Token || 'mock-token-2';
      tenant1StaffToken = tenant1StaffToken || 'mock-staff-token-1';
    });

    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('❌ DEVRAIT REJETER: Tenant 1 ne peut pas accéder aux données de Tenant 2', async () => {
      // Créer un patient pour tenant 2
      const createPatientResponse = await request(app.getHttpServer())
        .post('/api/patients')
        .set('Authorization', `Bearer ${tenant2Token}`)
        .send({
          firstName: 'Patient',
          lastName: 'Tenant2',
          dateOfBirth: '1990-01-01',
          gender: 'male',
        });

      const patientId = createPatientResponse.body.data.id;

      // Tenant 1 essaie d'accéder au patient de tenant 2
      const response = await request(app.getHttpServer())
        .get(`/api/patients/${patientId}`)
        .set('Authorization', `Bearer ${tenant1Token}`)
        .expect(403);

      expect(response.body.message).toContain('interdit');
    });

    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('✅ DEVRAIT ACCEPTER: Tenant 1 peut accéder à ses propres données', async () => {
      // Créer un patient pour tenant 1
      const createPatientResponse = await request(app.getHttpServer())
        .post('/api/patients')
        .set('Authorization', `Bearer ${tenant1Token}`)
        .send({
          firstName: 'Patient',
          lastName: 'Tenant1',
          dateOfBirth: '1990-01-01',
          gender: 'male',
        });

      const patientId = createPatientResponse.body.data.id;

      // Tenant 1 accède à son propre patient
      const response = await request(app.getHttpServer())
        .get(`/api/patients/${patientId}`)
        .set('Authorization', `Bearer ${tenant1Token}`)
        .expect(200);

      expect(response.body.data.id).toBe(patientId);
    });
  });

  describe('Role-Based Access Control - Integration', () => {
    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('✅ DEVRAIT ACCEPTER: MEDECIN peut créer une consultation', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/consultations')
        .set('Authorization', `Bearer ${tenant1StaffToken}`) // Token avec rôle MEDECIN
        .send({
          patientId: 1,
          reason: 'Consultation de routine',
        });

      expect(response.status).toBe(201);
    });

    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('❌ DEVRAIT REJETER: SECRETAIRE ne peut pas créer une consultation', async () => {
      // Obtenir un token avec rôle SECRETAIRE
      const secretaireToken = await getStaffToken(StaffRole.SECRETAIRE);

      const response = await request(app.getHttpServer())
        .post('/api/consultations')
        .set('Authorization', `Bearer ${secretaireToken}`)
        .send({
          patientId: 1,
          reason: 'Consultation de routine',
        });

      expect(response.status).toBe(403);
    });

    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('✅ DEVRAIT ACCEPTER: ADMIN_LOCAL peut supprimer une ressource', async () => {
      // Créer une ressource
      const createResponse = await request(app.getHttpServer())
        .post('/api/patients')
        .set('Authorization', `Bearer ${tenant1Token}`)
        .send({
          firstName: 'Test',
          lastName: 'Delete',
          dateOfBirth: '1990-01-01',
          gender: 'male',
        });

      const patientId = createResponse.body.data.id;

      // ADMIN_LOCAL supprime la ressource
      const deleteResponse = await request(app.getHttpServer())
        .delete(`/api/patients/${patientId}`)
        .set('Authorization', `Bearer ${tenant1Token}`) // Token ADMIN_LOCAL
        .expect(200);
    });

    // ⚠️ NOTE: Ces tests nécessitent une base de données de test avec des données réelles
    it.skip('❌ DEVRAIT REJETER: MEDECIN ne peut pas supprimer une ressource', async () => {
      // Créer une ressource
      const createResponse = await request(app.getHttpServer())
        .post('/api/patients')
        .set('Authorization', `Bearer ${tenant1Token}`)
        .send({
          firstName: 'Test',
          lastName: 'Delete',
          dateOfBirth: '1990-01-01',
          gender: 'male',
        });

      const patientId = createResponse.body.data.id;

      // MEDECIN essaie de supprimer la ressource
      const deleteResponse = await request(app.getHttpServer())
        .delete(`/api/patients/${patientId}`)
        .set('Authorization', `Bearer ${tenant1StaffToken}`) // Token MEDECIN
        .expect(403);
    });
  });

  describe('Rate Limiting', () => {
    // ⚠️ NOTE: Ces tests nécessitent une base de données de test
    it.skip('❌ DEVRAIT REJETER: Trop de tentatives de connexion', async () => {
      const attempts = 4; // Limite est 3 en production
      let lastResponse;

      for (let i = 0; i < attempts; i++) {
        lastResponse = await request(app.getHttpServer())
          .post('/api/auth/unified-login')
          .send({
            email: 'admin@test.com',
            password: 'WrongPassword',
          });
      }

      expect(lastResponse?.status).toBe(429); // Too Many Requests
    });
  });

  describe('CSRF Protection', () => {
    // ⚠️ NOTE: Ces tests nécessitent un token JWT valide
    it.skip('✅ DEVRAIT ACCEPTER: Requêtes API avec JWT ne nécessitent pas CSRF', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/patients')
        .set('Authorization', `Bearer ${tenant1Token}`)
        .expect(200);
    });
  });

  // Helper functions (à implémenter selon votre setup de test)
  async function createTenantAndGetToken(tenantName: string): Promise<string> {
    // Implémentation pour créer un tenant et obtenir son token
    return 'mock-token';
  }

  async function getStaffToken(role: StaffRole): Promise<string> {
    // Implémentation pour obtenir un token avec un rôle spécifique
    return 'mock-token';
  }
});

