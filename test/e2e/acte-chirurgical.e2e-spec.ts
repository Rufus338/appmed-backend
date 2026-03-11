import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('ActeChirurgical E2E', () => {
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

  it('should create an acte chirurgical', async () => {
    const res = await request(app.getHttpServer())
      .post('/acte-chirurgical')
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({
        dateOperation: new Date().toISOString(),
        indication: 'Appendicite aiguë',
        diagnosticPreOp: 'Appendicite',
        typeIntervention: 'Chirurgie générale',
        deroulement: 'Déroulement normal',
        constats: 'Constats per-opératoires',
        actesPoses: 'Appendicectomie réalisée',
        surveillancePostOp: 'Surveillance standard',
        chirurgienPrincipal: 'Dr X',
        assistants: ['Dr Y', 'Dr Z'],
        anesthesiste: 'Dr A',
        patientId: 1,
        consultationId: 1,
      });
    expect(res.status).toBe(201);
    acteId = res.body.id;
  });

  it('should get the acte chirurgical', async () => {
    const res = await request(app.getHttpServer())
      .get(`/acte-chirurgical/${acteId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(acteId);
  });

  it('should update the acte chirurgical', async () => {
    const res = await request(app.getHttpServer())
      .put(`/acte-chirurgical/${acteId}`)
      .set('Authorization', `Bearer ${jwtToken}`)
      .send({ indication: 'Appendicite modifiée' });
    expect(res.status).toBe(200);
    expect(res.body.indication).toBe('Appendicite modifiée');
  });

  it('should delete the acte chirurgical', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/acte-chirurgical/${acteId}`)
      .set('Authorization', `Bearer ${jwtToken}`);
    expect(res.status).toBe(200);
  });

  afterAll(async () => {
    await app.close();
  });
}); 