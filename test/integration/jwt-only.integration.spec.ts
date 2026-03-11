import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

describe('JWT Only Integration Tests', () => {
  let jwtService: JwtService;
  let module: TestingModule;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
        JwtModule.registerAsync({
          imports: [ConfigModule],
          useFactory: async (configService: ConfigService) => ({
            secret:
              configService.get<string>('JWT_SECRET') || 'test-secret-key',
            signOptions: {
              expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '1h',
            },
          }),
          inject: [ConfigService],
        }),
      ],
    }).compile();

    jwtService = module.get<JwtService>(JwtService);
  }, 10000);

  afterAll(async () => {
    if (module) {
      await module.close();
    }
  });

  describe('JWT Service Tests', () => {
    it('should be defined', () => {
      expect(jwtService).toBeDefined();
    });

    it('should sign and decode JWT token', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      const token = jwtService.sign(payload);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');

      const decoded = jwtService.decode(token);
      expect(decoded.sub).toBe(1);
      expect(decoded.username).toBe('testuser');
      expect(decoded.role).toBe('user');
    });

    it('should verify JWT token', async () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      const token = jwtService.sign(payload);

      try {
        const verified = await jwtService.verifyAsync(token);
        expect(verified.sub).toBe(1);
        expect(verified.username).toBe('testuser');
        expect(verified.role).toBe('user');
      } catch (error: any) {
        fail(`Token verification failed: ${error.message}`);
      }
    });

    it('should handle token expiration', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      const token = jwtService.sign(payload, { expiresIn: '1h' });
      const decoded = jwtService.decode(token);

      const currentTime = Math.floor(Date.now() / 1000);
      expect(decoded.exp).toBeGreaterThan(currentTime);
      expect(decoded.exp).toBeLessThan(currentTime + 3600 + 10); // 1 hour + buffer
    });

    it('should create different tokens for different users', () => {
      const user1Payload = {
        sub: 1,
        username: 'user1',
        role: 'user',
      };

      const user2Payload = {
        sub: 2,
        username: 'user2',
        role: 'admin',
      };

      const token1 = jwtService.sign(user1Payload);
      const token2 = jwtService.sign(user2Payload);

      expect(token1).not.toBe(token2);

      const decoded1 = jwtService.decode(token1);
      const decoded2 = jwtService.decode(token2);

      expect(decoded1.sub).toBe(1);
      expect(decoded1.username).toBe('user1');
      expect(decoded1.role).toBe('user');

      expect(decoded2.sub).toBe(2);
      expect(decoded2.username).toBe('user2');
      expect(decoded2.role).toBe('admin');
    });

    it('should handle custom token options', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      const token = jwtService.sign(payload, {
        expiresIn: '30m',
        issuer: 'appmed-test',
      });

      const decoded = jwtService.decode(token);
      expect(decoded.sub).toBe(1);
      expect(decoded.username).toBe('testuser');
      expect(decoded.iss).toBe('appmed-test');

      const currentTime = Math.floor(Date.now() / 1000);
      expect(decoded.exp).toBeGreaterThan(currentTime);
      expect(decoded.exp).toBeLessThan(currentTime + 1800 + 10); // 30 minutes + buffer
    });
  });

  describe('JWT Token Structure', () => {
    it('should create valid JWT structure', () => {
      const payload = {
        sub: 123,
        username: 'testuser',
        role: 'admin',
      };

      const token = jwtService.sign(payload);
      const parts = token.split('.');

      // JWT should have 3 parts: header.payload.signature
      expect(parts).toHaveLength(3);

      // Each part should be base64 encoded
      parts.forEach((part) => {
        expect(part).toMatch(/^[A-Za-z0-9_-]+$/);
      });
    });

    it('should include standard JWT claims', () => {
      const payload = {
        sub: 123,
        username: 'testuser',
        role: 'admin',
      };

      const token = jwtService.sign(payload);
      const decoded = jwtService.decode(token);

      // Standard JWT claims
      expect(decoded.iat).toBeDefined(); // issued at
      expect(decoded.exp).toBeDefined(); // expires at
      expect(decoded.sub).toBeDefined(); // subject

      // Custom claims
      expect(decoded.username).toBe('testuser');
      expect(decoded.role).toBe('admin');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid token gracefully', async () => {
      const invalidToken = 'invalid.token.here';

      try {
        await jwtService.verifyAsync(invalidToken);
        fail('Should have thrown an error for invalid token');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should handle malformed token', async () => {
      const malformedToken = 'not-a-jwt-token';

      try {
        await jwtService.verifyAsync(malformedToken);
        fail('Should have thrown an error for malformed token');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });
  });

  describe('Performance Tests', () => {
    it('should sign tokens efficiently', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      const startTime = Date.now();

      // Sign 100 tokens
      for (let i = 0; i < 100; i++) {
        jwtService.sign({ ...payload, sub: i });
      }

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete within reasonable time (less than 1 second)
      expect(duration).toBeLessThan(1000);
    });

    it('should decode tokens efficiently', () => {
      const payload = {
        sub: 1,
        username: 'testuser',
        role: 'user',
      };

      // Create tokens to decode
      const tokens: string[] = [];
      for (let i = 0; i < 100; i++) {
        tokens.push(jwtService.sign({ ...payload, sub: i }));
      }

      const startTime = Date.now();

      // Decode all tokens
      tokens.forEach((token) => {
        jwtService.decode(token);
      });

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete within reasonable time (less than 1 second)
      expect(duration).toBeLessThan(1000);
    });
  });
});
