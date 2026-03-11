import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Patient Performance', () => {
  let app: INestApplication;
  let jwtToken: string;
  let patientId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();

    // Authentification (à adapter selon ton endpoint d'auth)
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin' });
    jwtToken = loginRes.body.access_token;
  });

  it('should handle 100 create requests in parallel', async () => {
    const promises = Array.from({ length: 100 }).map(() =>
      request(app.getHttpServer())
        .post('/patient')
        .set('Authorization', `Bearer ${jwtToken}`)
        .send({
          nom: 'Perf',
          prenom: 'Test',
          dateNaissance: '2000-01-01',
          sexe: 'M',
          telephone: '0600000000',
          adresse: 'Perf',
        })
    );
    const results = await Promise.all(promises);
    results.forEach(res => expect(res.status).toBe(201));
    patientId = results[0].body.id;
  });

  it('should handle 100 get requests in parallel', async () => {
    const promises = Array.from({ length: 100 }).map(() =>
      request(app.getHttpServer())
        .get(`/patient/${patientId}`)
        .set('Authorization', `Bearer ${jwtToken}`)
    );
    const results = await Promise.all(promises);
    results.forEach(res => expect(res.status).toBe(200));
  });

  afterAll(async () => {
    await app.close();
  });
}); 