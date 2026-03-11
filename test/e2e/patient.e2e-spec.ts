import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Patient E2E', () => {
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

  it('should create a patient', async () => {
    const res = await request(app.getHttpServer())
      .post('/patient')
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({
        nom: 'Test',
        prenom: 'Patient',
        dateNaissance: '2000-01-01',
        sexe: 'M',
        telephone: '0600000000',
        adresse: 'Test',
      });
    expect(res.status).toBe(201);
    patientId = res.body.id;
  });

  it('should get the patient', async () => {
    const res = await request(app.getHttpServer())
      .get(`/patient/${patientId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(patientId);
  });

  it('should update the patient', async () => {
    const res = await request(app.getHttpServer())
      .put(`/patient/${patientId}`)
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({ adresse: 'Nouvelle adresse' });
    expect(res.status).toBe(200);
    expect(res.body.adresse).toBe('Nouvelle adresse');
  });

  it('should delete the patient', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/patient/${patientId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
  });

  afterAll(async () => {
    await app.close();
  });
}); 