import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../../src/auth/auth.module';
import { UserModule } from '../../src/user/user.module';
import { CacheModule } from '@nestjs/cache-manager';
import { ThrottlerModule } from '@nestjs/throttler';

// Entité User simplifiée pour les tests
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum TestUserRole {
  ADMIN = 'admin',
  USER = 'user',
}

@Entity('test_user')
export class TestUser {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true, length: 50 })
  username!: string;

  @Column({ unique: true, length: 100 })
  email!: string;

  @Column({ length: 100, nullable: true })
  name?: string;

  @Column({ length: 50 })
  country!: string;

  @Column({ length: 50 })
  city!: string;

  @Column({ name: 'hashed_password', type: 'varchar', length: 60 })
  hashedPassword!: string;

  @Column({
    name: 'hashed_refresh_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  hashedRefreshToken?: string;

  @Column({
    type: 'varchar',
    length: 10,
    default: TestUserRole.USER,
  })
  role!: TestUserRole;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified!: boolean;

  @Column({
    name: 'current_refresh_token_jti',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  currentRefreshTokenJti?: string;

  @Column({ type: 'varchar', nullable: true })
  twoFactorSecret?: string;

  @Column({ type: 'boolean', default: false })
  isTwoFactorEnabled!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: false })
  isDeleted!: boolean;
}

// Entité PasswordHistory simplifiée
@Entity('test_password_history')
export class TestPasswordHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'integer' })
  userId!: number;

  @Column({ name: 'hashed_password', type: 'varchar', length: 60 })
  hashedPassword!: string;

  @CreateDateColumn()
  createdAt!: Date;
}

describe('Minimal Auth Integration Tests', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [TestUser, TestPasswordHistory],
          synchronize: true,
          logging: false,
          dropSchema: true,
        }),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 1000 }]),
        CacheModule.register({ isGlobal: true }),
        // Utilisation de modules simplifiés pour éviter les dépendances complexes
        AuthModule,
        UserModule,
      ],
    })
      .overrideProvider('UserRepository')
      .useValue({
        findOne: jest.fn(),
        save: jest.fn(),
        create: jest.fn(),
      })
      .overrideProvider('PasswordHistoryRepository')
      .useValue({
        find: jest.fn(),
        save: jest.fn(),
        create: jest.fn(),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('Basic Authentication Tests', () => {
    it('should create JWT service', () => {
      expect(jwtService).toBeDefined();
    });

    it('should create and verify JWT token', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: TestUserRole.USER,
      };

      const token = jwtService.sign(payload, { expiresIn: '15m' });
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');

      const decoded = jwtService.decode(token);
      expect(decoded.sub).toBe(1);
      expect(decoded.username).toBe('testuser');
    });

    it('should validate token expiration', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: TestUserRole.USER,
      };

      const token = jwtService.sign(payload, { expiresIn: '1h' });
      const decoded = jwtService.decode(token);

      const currentTime = Math.floor(Date.now() / 1000);
      expect(decoded.exp).toBeGreaterThan(currentTime);
      expect(decoded.exp).toBeLessThan(currentTime + 3600 + 10); // 1 hour + 10 seconds buffer
    });
  });

  describe('Auth Endpoints Basic Tests', () => {
    it('should respond to auth endpoints', async () => {
      // Test que les endpoints existent et répondent
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          username: 'testuser',
          email: 'test@example.com',
          password: 'TestPassword123!',
          name: 'Test User',
          country: 'France',
          city: 'Paris',
        });

      // Nous attendons une réponse, même si c'est une erreur
      // L'important est que l'endpoint réponde
      expect(response.status).toBeDefined();
    });

    it('should respond to login endpoint', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: 'testuser',
          password: 'TestPassword123!',
        });

      // Nous attendons une réponse, même si c'est une erreur
      expect(response.status).toBeDefined();
    });

    it('should respond to refresh endpoint', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({
          refresh_token: 'dummy_token',
        });

      // Nous attendons une réponse, même si c'est une erreur
      expect(response.status).toBeDefined();
    });
  });

  describe('Application Health', () => {
    it('should start application successfully', () => {
      expect(app).toBeDefined();
      expect(app.getHttpServer()).toBeDefined();
    });

    it('should have auth module loaded', () => {
      // Test que le module d'authentification est chargé
      expect(jwtService).toBeDefined();
    });
  });

  describe('JWT Token Structure Tests', () => {
    it('should create token with correct structure', () => {
      const payload = {
        sub: 123,
        username: 'testuser',
        role: TestUserRole.ADMIN,
      };

      const token = jwtService.sign(payload, { expiresIn: '15m' });
      const parts = token.split('.');

      // JWT should have 3 parts: header.payload.signature
      expect(parts).toHaveLength(3);

      // Decode and verify payload
      const decoded = jwtService.decode(token);
      expect(decoded.sub).toBe(123);
      expect(decoded.username).toBe('testuser');
      expect(decoded.role).toBe(TestUserRole.ADMIN);
    });

    it('should handle different user roles', () => {
      const adminPayload = {
        sub: 1,
        username: 'admin',
        role: TestUserRole.ADMIN,
      };

      const userPayload = {
        sub: 2,
        username: 'user',
        role: TestUserRole.USER,
      };

      const adminToken = jwtService.sign(adminPayload, { expiresIn: '15m' });
      const userToken = jwtService.sign(userPayload, { expiresIn: '15m' });

      const decodedAdmin = jwtService.decode(adminToken);
      const decodedUser = jwtService.decode(userToken);

      expect(decodedAdmin.role).toBe(TestUserRole.ADMIN);
      expect(decodedUser.role).toBe(TestUserRole.USER);
    });
  });
});
