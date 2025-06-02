import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../app.module';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';

jest.mock('@nestjs/jwt');

describe('Auth Integration Tests', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let userService: UserService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
    userService = moduleFixture.get<UserService>(UserService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should block access with JWT token of a deactivated user', async () => {
    const token = 'valid.token';
    jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({ sub: 1 });
    jest.spyOn(userService, 'findUserById').mockResolvedValue({ isActive: false, isDeleted: false } as any);

    await request(app.getHttpServer())
      .get('/protected-route')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('should mask sensitive fields via interceptor', async () => {
    const token = 'valid.token';
    jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({ sub: 1 });
    jest.spyOn(userService, 'findUserById').mockResolvedValue({ isActive: true, isDeleted: false } as any);

    await request(app.getHttpServer())
      .get('/sensitive-data-route')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.sensitiveField).toBe('***');
      });
  });
}); 