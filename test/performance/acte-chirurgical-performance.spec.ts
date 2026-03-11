import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('ActeChirurgical Performance', () => {
  let app: INestApplication;
  let jwtToken: string;
  let acteId: number;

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
        .post('/acte-chirurgical')
        .set('Authorization', `Bearer ${jwtToken}`)
        .send({
          dateOperation: new Date().toISOString(),
          indication: 'PerfTest',
          diagnosticPreOp: 'PerfTest',
          typeIntervention: 'PerfTest',
          deroulement: 'PerfTest',
          constats: 'PerfTest',
          actesPoses: 'PerfTest',
          surveillancePostOp: 'PerfTest',
          chirurgienPrincipal: 'PerfTest',
          assistants: ['PerfTest'],
          anesthesiste: 'PerfTest',
          patientId: 1,
          consultationId: 1,
        })
    );
    const results = await Promise.all(promises);
    results.forEach(res => expect(res.status).toBe(201));
    acteId = results[0].body.id;
  });

  it('should handle 100 get requests in parallel', async () => {
    const promises = Array.from({ length: 100 }).map(() =>
      request(app.getHttpServer())
        .get(`/acte-chirurgical/${acteId}`)
        .set('Authorization', `Bearer ${jwtToken}`)
    );
    const results = await Promise.all(promises);
    results.forEach(res => expect(res.status).toBe(200));
  });

  afterAll(async () => {
    await app.close();
  });
}); 