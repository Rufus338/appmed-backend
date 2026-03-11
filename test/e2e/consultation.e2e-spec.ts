import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Consultation E2E', () => {
  let app: INestApplication;
  let jwtToken: string;
  let consultationId: number;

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

  it('should create a consultation', async () => {
    const res = await request(app.getHttpServer())
      .post('/consultation')
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({
        motif: 'Test',
        diagnostic: 'Test',
        patientId: 1,
      });
    expect(res.status).toBe(201);
    consultationId = res.body.id;
  });

  it('should get the consultation', async () => {
    const res = await request(app.getHttpServer())
      .get(`/consultation/${consultationId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(consultationId);
  });

  it('should update the consultation', async () => {
    const res = await request(app.getHttpServer())
      .put(`/consultation/${consultationId}`)
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({ diagnostic: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body.diagnostic).toBe('Updated');
  });

  it('should delete the consultation', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/consultation/${consultationId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
  });

  afterAll(async () => {
    await app.close();
  });
}); 