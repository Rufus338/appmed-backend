import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../app.module';
import { AppLogger } from '../common/logger/logger.service';

jest.mock('../common/logger/logger.service');

describe('Unauthorized Access Simulation', () => {
  let app: INestApplication;
  let logger: AppLogger;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    logger = moduleFixture.get<AppLogger>(AppLogger);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should log unauthorized access attempt', async () => {
    const logSpy = jest.spyOn(logger, 'warn');

    await request(app.getHttpServer())
      .get('/protected-route')
      .set('Authorization', 'Bearer invalid.token')
      .expect(401);

    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Access denied. IP:'));
  });
});