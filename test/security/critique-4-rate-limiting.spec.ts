import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('CRITIQUE #4: Rate Limiting', () => {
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

  it('should block after 3 failed login attempts', async () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'wrong-password',
    };

    // Tentatives 1-3: 401 (ou 429 si rate limit déjà actif)
    for (let i = 0; i < 3; i++) {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(loginDto);
      
      // Peut être 401 (invalid credentials) ou 429 (rate limited)
      expect([401, 429]).toContain(response.status);
    }

    // Tentative 4: 429 Too Many Requests
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(loginDto);
    
    expect(response.status).toBe(429);
  }, 30000);
});

