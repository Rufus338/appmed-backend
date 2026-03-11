import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('API Performance Tests', () => {
  let app: INestApplication;
  let authToken: string;
  let patientIds: number[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Setup: Créer un utilisateur et des données de test
    await setupTestData();
  }, 120000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  async function setupTestData() {
    // Créer un utilisateur
    const authResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'perftest',
        email: 'perf@test.com',
        password: 'Password123!',
        name: 'Performance Test User',
        country: 'France',
        city: 'Paris',
      });

    authToken = authResponse.body.access_token;

    // Créer un staff
    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        role: 'MEDECIN',
        specialite: 'Médecine générale',
        numeroOrdre: 'PERF123456',
      });

    // Créer plusieurs patients pour les tests de performance
    const patientPromises: any[] = [];
    for (let i = 0; i < 50; i++) {
      patientPromises.push(
        request(app.getHttpServer())
          .post('/patients')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            nom: `Patient${i}`,
            prenom: `Test${i}`,
            dateNaissance: '1980-01-01',
            sexe: i % 2 === 0 ? 'M' : 'F',
            telephone: `012345678${i.toString().padStart(2, '0')}`,
            email: `patient${i}@test.com`,
          }),
      );
    }

    const patientResponses = await Promise.all(patientPromises);
    patientIds = patientResponses.map((response) => response.body.id);
  }

  describe('Authentication Performance', () => {
    it('should handle login requests efficiently', async () => {
      const iterations = 10;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();

        await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: 'perf@test.com',
            password: 'Password123!',
          })
          .expect(200);

        times.push(Date.now() - start);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      const maxTime = Math.max(...times);

      console.log(`Login - Temps moyen: ${avgTime}ms, Temps max: ${maxTime}ms`);

      expect(avgTime).toBeLessThan(500); // Moins de 500ms en moyenne
      expect(maxTime).toBeLessThan(1000); // Moins de 1s maximum
    });

    it('should handle token refresh efficiently', async () => {
      // Obtenir un refresh token
      const loginResponse = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'perf@test.com',
          password: 'Password123!',
        });

      const refreshToken = loginResponse.body.refresh_token;
      const iterations = 10;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();

        await request(app.getHttpServer())
          .post('/auth/refresh')
          .send({
            refresh_token: refreshToken,
          })
          .expect(200);

        times.push(Date.now() - start);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Token refresh - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(300); // Moins de 300ms en moyenne
    });
  });

  describe('Patient Management Performance', () => {
    it('should list patients efficiently with pagination', async () => {
      const iterations = 5;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();

        const response = await request(app.getHttpServer())
          .get('/patients?page=1&limit=20')
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        times.push(Date.now() - start);
        expect(response.body.data).toBeDefined();
        expect(response.body.meta).toBeDefined();
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Liste patients - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(800); // Moins de 800ms en moyenne
    });

    it('should search patients efficiently', async () => {
      const searchTerms = ['Patient1', 'Test', 'M', 'F'];
      const times: number[] = [];

      for (const term of searchTerms) {
        const start = Date.now();

        const response = await request(app.getHttpServer())
          .get(`/patients?search=${term}`)
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        times.push(Date.now() - start);
        expect(response.body.data).toBeDefined();
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Recherche patients - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(600); // Moins de 600ms en moyenne
    });

    it('should handle patient creation efficiently', async () => {
      const iterations = 10;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();

        await request(app.getHttpServer())
          .post('/patients')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            nom: `PerfPatient${i}`,
            prenom: `Test${i}`,
            dateNaissance: '1990-01-01',
            sexe: 'M',
            telephone: `099999999${i}`,
            email: `perfpatient${i}@test.com`,
          })
          .expect(201);

        times.push(Date.now() - start);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Création patient - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(400); // Moins de 400ms en moyenne
    });
  });

  describe('Consultation Performance', () => {
    it('should create consultations efficiently', async () => {
      const iterations = 10;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const patientId = patientIds[i % patientIds.length];
        const start = Date.now();

        await request(app.getHttpServer())
          .post('/consultations')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            patientId: patientId,
            motifConsultation: `Consultation performance ${i}`,
            plaintesPrincipales: 'Test de performance',
            examenClinique: 'Examen normal',
            diagnosticsConfirmes: ['Test'],
            planTraitement: 'Suivi',
          })
          .expect(201);

        times.push(Date.now() - start);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Création consultation - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(500); // Moins de 500ms en moyenne
    });

    it('should list consultations efficiently', async () => {
      const iterations = 5;
      const times: number[] = [];

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();

        const response = await request(app.getHttpServer())
          .get('/consultations?page=1&limit=20')
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        times.push(Date.now() - start);
        expect(response.body.data).toBeDefined();
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;

      console.log(`Liste consultations - Temps moyen: ${avgTime}ms`);
      expect(avgTime).toBeLessThan(700); // Moins de 700ms en moyenne
    });
  });

  describe('Database Performance', () => {
    it('should handle concurrent read operations', async () => {
      const concurrentRequests = 20;
      const start = Date.now();

      const promises = Array(concurrentRequests)
        .fill(null)
        .map(() =>
          request(app.getHttpServer())
            .get('/patients?limit=10')
            .set('Authorization', `Bearer ${authToken}`),
        );

      const responses = await Promise.all(promises);
      const totalTime = Date.now() - start;

      console.log(
        `${concurrentRequests} requêtes concurrentes - Temps total: ${totalTime}ms`,
      );

      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      expect(totalTime).toBeLessThan(5000); // Moins de 5 secondes pour 20 requêtes
    });

    it('should handle mixed read/write operations', async () => {
      const operations: any[] = [];
      const start = Date.now();

      // Mélange d'opérations de lecture et d'écriture
      for (let i = 0; i < 10; i++) {
        if (i % 2 === 0) {
          // Opération de lecture
          operations.push(
            request(app.getHttpServer())
              .get('/patients?limit=5')
              .set('Authorization', `Bearer ${authToken}`),
          );
        } else {
          // Opération d'écriture
          operations.push(
            request(app.getHttpServer())
              .post('/patients')
              .set('Authorization', `Bearer ${authToken}`)
              .send({
                nom: `MixedOp${i}`,
                prenom: 'Test',
                dateNaissance: '1985-01-01',
                sexe: 'F',
                telephone: `088888888${i}`,
                email: `mixedop${i}@test.com`,
              }),
          );
        }
      }

      const responses = await Promise.all(operations);
      const totalTime = Date.now() - start;

      console.log(`Opérations mixtes - Temps total: ${totalTime}ms`);

      responses.forEach((response) => {
        expect([200, 201]).toContain(response.status);
      });

      expect(totalTime).toBeLessThan(8000); // Moins de 8 secondes
    });
  });

  describe('Memory and Resource Usage', () => {
    it('should handle large result sets efficiently', async () => {
      const start = Date.now();
      const initialMemory = process.memoryUsage();

      const response = await request(app.getHttpServer())
        .get('/patients?limit=100')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      const finalMemory = process.memoryUsage();
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
      const responseTime = Date.now() - start;

      console.log(
        `Large result set - Temps: ${responseTime}ms, Mémoire: ${memoryIncrease / 1024 / 1024}MB`,
      );

      expect(response.body.data).toBeDefined();
      expect(responseTime).toBeLessThan(2000); // Moins de 2 secondes
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024); // Moins de 50MB
    });
  });

  describe('API Response Time Benchmarks', () => {
    const benchmarks = [
      { endpoint: 'GET /patients', maxTime: 800 },
      { endpoint: 'POST /patients', maxTime: 400 },
      { endpoint: 'GET /consultations', maxTime: 700 },
      { endpoint: 'POST /consultations', maxTime: 500 },
      { endpoint: 'GET /dashboard/stats', maxTime: 1000 },
    ];

    benchmarks.forEach(({ endpoint, maxTime }) => {
      it(`should meet performance benchmark for ${endpoint}`, async () => {
        const iterations = 5;
        const times: number[] = [];

        for (let i = 0; i < iterations; i++) {
          const start = Date.now();

          let response;
          if (endpoint.includes('POST /patients')) {
            response = await request(app.getHttpServer())
              .post('/patients')
              .set('Authorization', `Bearer ${authToken}`)
              .send({
                nom: `Benchmark${i}`,
                prenom: 'Test',
                dateNaissance: '1990-01-01',
                sexe: 'M',
                telephone: `077777777${i}`,
                email: `benchmark${i}@test.com`,
              });
          } else if (endpoint.includes('POST /consultations')) {
            response = await request(app.getHttpServer())
              .post('/consultations')
              .set('Authorization', `Bearer ${authToken}`)
              .send({
                patientId: patientIds[0],
                motifConsultation: `Benchmark ${i}`,
                plaintesPrincipales: 'Test benchmark',
                examenClinique: 'Normal',
                diagnosticsConfirmes: ['Test'],
              });
          } else if (endpoint.includes('GET /patients')) {
            response = await request(app.getHttpServer())
              .get('/patients?limit=20')
              .set('Authorization', `Bearer ${authToken}`);
          } else if (endpoint.includes('GET /consultations')) {
            response = await request(app.getHttpServer())
              .get('/consultations?limit=20')
              .set('Authorization', `Bearer ${authToken}`);
          } else if (endpoint.includes('GET /dashboard/stats')) {
            response = await request(app.getHttpServer())
              .get('/dashboard/stats')
              .set('Authorization', `Bearer ${authToken}`);
          }

          times.push(Date.now() - start);
          expect([200, 201]).toContain(response.status);
        }

        const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
        const maxResponseTime = Math.max(...times);

        console.log(
          `${endpoint} - Temps moyen: ${avgTime}ms, Max: ${maxResponseTime}ms`,
        );

        expect(avgTime).toBeLessThan(maxTime);
        expect(maxResponseTime).toBeLessThan(maxTime * 1.5); // 50% de marge pour les pics
      });
    });
  });
});
