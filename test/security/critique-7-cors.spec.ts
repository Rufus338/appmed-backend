import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('CRITIQUE #7: CORS', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reject unauthorized origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'https://malicious-site.com')
      .expect(200); // Health endpoint peut être accessible

    // Vérifier que CORS headers ne sont pas présents pour origine non autorisée
    expect(response.headers['access-control-allow-origin']).not.toBe('https://malicious-site.com');
  });

  it('should allow localhost origin in development', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200);

    // En développement, localhost devrait être autorisé
    if (process.env.NODE_ENV !== 'production') {
      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    }
  });
});

