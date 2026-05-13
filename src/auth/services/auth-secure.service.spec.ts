import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthSecureService } from './auth-secure.service';
import { AuthAccount } from '../entities/auth-account.entity';
import { Identity } from '../entities/identity.entity';
import { User } from '../../user/user.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { AuditService } from '../../audit/audit.service';
import {
  AccessDecisionService,
  ClientInfo,
} from '../../security/access-decision.service';
import { StaffMigrationService } from '../../staff/services/staff-migration.service';
import { RedisCacheService } from '../../cache/redis-cache.service';
import { EmailService } from '../../email/email.service';

describe('AuthSecureService', () => {
  let service: AuthSecureService;
  let jwtService: JwtService;
  let authAccountRepository: Repository<AuthAccount>;
  let identityRepository: Repository<Identity>;
  let membershipRepository: Repository<StaffMembership>;
  let userRepository: Repository<User>;
  let redisCache: RedisCacheService;
  let auditService: AuditService;
  let accessDecisionService: AccessDecisionService;
  let staffMigrationService: StaffMigrationService;

  const mockClientInfo: ClientInfo = {
    ipAddress: '127.0.0.1',
    userAgent: 'Mozilla/5.0',
    deviceFingerprint: 'fingerprint-123',
    sessionId: 'session-123',
    timestamp: new Date(),
  };

  const mockIdentity: Partial<Identity> = {
    id: 'identity-123',
    fullName: 'Dr. Test',
    getActiveMemberships: jest.fn().mockReturnValue([]),
  };

  const mockAuthAccount: Partial<AuthAccount> = {
    id: 'auth-account-123',
    email: 'test@example.com',
    passwordHash: 'hashed-password',
    identity: mockIdentity as Identity,
    isLocked: jest.fn().mockReturnValue(false),
    resetSecurityCounters: jest.fn(),
    incrementFailedAttempts: jest.fn(),
  };

  const mockMembership: Partial<StaffMembership> = {
    id: 'membership-123',
    identityId: 'identity-123',
    structureId: 'structure-123',
    status: MembershipStatus.ACTIVE,
    isCurrentlyActive: jest.fn().mockReturnValue(true),
    getActiveRoles: jest.fn().mockReturnValue([]),
    identity: {
      ...mockIdentity,
      id: 'identity-123',
    } as Identity,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthSecureService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
            decode: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_SECRET') return 'test-jwt-secret';
              if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret';
              if (key === 'JWT_EXPIRES_IN') return '1h';
              if (key === 'JWT_REFRESH_EXPIRES_IN') return '7d';
              return undefined;
            }),
          },
        },
        {
          provide: getRepositoryToken(AuthAccount),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: RedisCacheService,
          useValue: {
            set: jest.fn(),
            get: jest.fn(),
            exists: jest.fn(),
            del: jest.fn(),
            delPattern: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
        {
          provide: AccessDecisionService,
          useValue: {
            decide: jest.fn(),
          },
        },
        {
          provide: StaffMigrationService,
          useValue: {
            migrateByEmail: jest.fn(),
          },
        },
        {
          provide: EmailService,
          useValue: {
            sendEmail: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthSecureService>(AuthSecureService);
    jwtService = module.get<JwtService>(JwtService);
    authAccountRepository = module.get<Repository<AuthAccount>>(
      getRepositoryToken(AuthAccount),
    );
    identityRepository = module.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );
    membershipRepository = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
    redisCache = module.get<RedisCacheService>(RedisCacheService);
    auditService = module.get<AuditService>(AuditService);
    accessDecisionService = module.get<AccessDecisionService>(
      AccessDecisionService,
    );
    staffMigrationService = module.get<StaffMigrationService>(
      StaffMigrationService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login audit fail-safe', () => {
    it('should still throw UnauthorizedException for a user fallback when audit logging fails', async () => {
      (redisCache.get as jest.Mock).mockResolvedValue(null);
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);
      (authAccountRepository.findOne as jest.Mock).mockResolvedValue(null);
      (userRepository.findOne as jest.Mock).mockResolvedValue({
        id: 7,
        email: 'user@example.com',
      } as User);
      (auditService.logAsync as jest.Mock).mockRejectedValue(
        new Error('audit backend unavailable'),
      );

      await expect(
        service.login({
          email: 'user@example.com',
          password: 'secret',
          clientInfo: mockClientInfo,
        }),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        service.login({
          email: 'user@example.com',
          password: 'secret',
          clientInfo: mockClientInfo,
        }),
      ).rejects.toThrow('Email ou mot de passe incorrect');
    });
  });

  describe('refreshTokens', () => {
    it('should throw UnauthorizedException if token is blacklisted', async () => {
      const refreshToken = 'blacklisted.token';
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
      });
      (redisCache.exists as jest.Mock).mockResolvedValue(true);

      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow('Session révoquée');
    });

    it('should throw UnauthorizedException if token does not contain membershipId', async () => {
      const refreshToken = 'token.without.membershipId';
      (redisCache.exists as jest.Mock).mockResolvedValue(false);
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        // Pas de membershipId
      });

      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow('membership manquant');
    });

    it('should throw UnauthorizedException if token binding is invalid', async () => {
      const refreshToken = 'token.with.invalid.binding';
      (redisCache.exists as jest.Mock).mockResolvedValue(false);
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
        deviceFingerprint: 'different-fingerprint',
        sessionId: 'different-session',
      });

      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow('Validation de session échouée');
    });

    it('should throw UnauthorizedException if membership is not found', async () => {
      const refreshToken = 'valid.token';
      // Calculer le hash du userAgent pour le token binding
      const crypto = require('crypto');
      const userAgentHash = crypto
        .createHash('sha256')
        .update(mockClientInfo.userAgent)
        .digest('hex');

      (redisCache.exists as jest.Mock).mockResolvedValue(false);
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
        deviceFingerprint: 'fingerprint-123',
        sessionId: 'session-123',
        userAgentHash: userAgentHash, // Hash du userAgent pour token binding
      });
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow('Compte ou accès non trouvé');
    });

    it('should throw UnauthorizedException if membership is not active', async () => {
      const refreshToken = 'valid.token';
      // Calculer le hash du userAgent pour le token binding
      const crypto = require('crypto');
      const userAgentHash = crypto
        .createHash('sha256')
        .update(mockClientInfo.userAgent)
        .digest('hex');

      (redisCache.exists as jest.Mock).mockResolvedValue(false);
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
        deviceFingerprint: 'fingerprint-123',
        sessionId: 'session-123',
        userAgentHash: userAgentHash, // Hash du userAgent pour token binding
      });
      (membershipRepository.findOne as jest.Mock).mockResolvedValue({
        ...mockMembership,
        isCurrentlyActive: jest.fn().mockReturnValue(false),
      });

      await expect(
        service.refreshTokens(refreshToken, mockClientInfo),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if all tokens are globally invalidated', async () => {
      const refreshToken = 'valid.token';
      // Calculer le hash du userAgent pour le token binding
      const crypto = require('crypto');
      const userAgentHash = crypto
        .createHash('sha256')
        .update(mockClientInfo.userAgent)
        .digest('hex');

      // isTokenBlacklisted appelle redisCache.exists une fois
      // Puis refreshTokens appelle redisCache.exists une deuxième fois pour vérifier l'invalidation globale
      (redisCache.exists as jest.Mock)
        .mockResolvedValueOnce(false) // Token not blacklisted (isTokenBlacklisted - premier appel)
        .mockResolvedValueOnce(true); // Globally invalidated (check global invalidation - deuxième appel)
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
        deviceFingerprint: 'fingerprint-123',
        sessionId: 'session-123',
        userAgentHash: userAgentHash, // Hash du userAgent pour token binding
      });
      (membershipRepository.findOne as jest.Mock).mockResolvedValue({
        ...mockMembership,
        identity: { id: 'identity-123' } as any,
      });

      // Appeler une seule fois et vérifier à la fois le type et le message
      try {
        await service.refreshTokens(refreshToken, mockClientInfo);
        fail('Expected UnauthorizedException to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedException);
        expect((error as UnauthorizedException).message).toBe(
          'Tous les tokens ont été invalidés. Veuillez vous reconnecter.',
        );
      }
    });

    it('should successfully refresh tokens and blacklist old token', async () => {
      const refreshToken = 'valid.token';
      const newAccessToken = 'new.access.token';
      const newRefreshToken = 'new.refresh.token';

      // Calculer le hash du userAgent pour le token binding
      const crypto = require('crypto');
      const userAgentHash = crypto
        .createHash('sha256')
        .update(mockClientInfo.userAgent)
        .digest('hex');
      const ipAddressHash = crypto
        .createHash('sha256')
        .update(mockClientInfo.ipAddress)
        .digest('hex');

      (redisCache.exists as jest.Mock)
        .mockResolvedValueOnce(false) // Token not blacklisted
        .mockResolvedValueOnce(false); // Not globally invalidated
      (jwtService.verify as jest.Mock).mockReturnValue({
        sub: 'identity-123',
        membershipId: 'membership-123',
        deviceFingerprint: 'fingerprint-123',
        sessionId: 'session-123',
        userAgentHash: userAgentHash, // Hash du userAgent pour token binding
        ipAddressHash: ipAddressHash,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      (membershipRepository.findOne as jest.Mock).mockResolvedValue(
        mockMembership,
      );
      // Mock UserRepository to return a user
      userRepository.findOne = jest.fn().mockResolvedValue({
        id: 1,
        publicId: 'structure-123',
      } as User);
      (jwtService.sign as jest.Mock)
        .mockReturnValueOnce(newAccessToken)
        .mockReturnValueOnce(newRefreshToken);
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);

      const result = await service.refreshTokens(refreshToken, mockClientInfo);

      expect(result.accessToken).toBe(newAccessToken);
      expect(result.refreshToken).toBe(newRefreshToken);
      expect(result.expiresIn).toBe(3600);
      // Vérifier que l'ancien token a été blacklisté
      expect(redisCache.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:token:'),
        expect.any(Object),
        expect.objectContaining({
          prefix: 'auth:',
        }),
      );
    });
  });

  describe('logout', () => {
    it('should blacklist the access token', async () => {
      const identityId = 'identity-123';
      const accessToken = 'access.token';

      (jwtService.decode as jest.Mock).mockReturnValue({
        jti: 'token-jti-123',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);
      (auditService.logAsync as jest.Mock).mockResolvedValue(undefined);

      await service.logout(identityId, accessToken);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:token:'),
        expect.objectContaining({
          blacklistedAt: expect.any(String),
        }),
        expect.objectContaining({
          prefix: 'auth:',
        }),
      );
    });

    it('should handle token without jti by hashing it', async () => {
      const identityId = 'identity-123';
      const accessToken = 'access.token';

      (jwtService.decode as jest.Mock).mockReturnValue({
        exp: Math.floor(Date.now() / 1000) + 3600,
        // Pas de jti
      });
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);
      (auditService.logAsync as jest.Mock).mockResolvedValue(undefined);

      await service.logout(identityId, accessToken);

      expect(redisCache.set).toHaveBeenCalled();
      expect(redisCache.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:token:'),
        expect.any(Object),
        expect.any(Object),
      );
    });
  });

  describe('isTokenBlacklisted', () => {
    it('should return true if token is blacklisted', async () => {
      const token = 'blacklisted.token';
      (jwtService.decode as jest.Mock).mockReturnValue({
        jti: 'token-jti-123',
      });
      (redisCache.exists as jest.Mock).mockResolvedValue(true);

      const result = await service.isTokenBlacklisted(token);

      expect(result).toBe(true);
    });

    it('should return false if token is not blacklisted', async () => {
      const token = 'valid.token';
      (jwtService.decode as jest.Mock).mockReturnValue({
        jti: 'token-jti-123',
      });
      (redisCache.exists as jest.Mock).mockResolvedValue(false);

      const result = await service.isTokenBlacklisted(token);

      expect(result).toBe(false);
    });

    it('should return true if Redis check fails (fail-secure)', async () => {
      const token = 'valid.token';
      (jwtService.decode as jest.Mock).mockReturnValue({
        jti: 'token-jti-123',
      });
      (redisCache.exists as jest.Mock).mockRejectedValue(
        new Error('Redis error'),
      );

      const result = await service.isTokenBlacklisted(token);

      expect(result).toBe(true);
    });
  });

  describe('blacklistToken', () => {
    it('should blacklist token with JTI', async () => {
      const token = 'token.with.jti';
      (jwtService.decode as jest.Mock).mockReturnValue({
        jti: 'token-jti-123',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);

      // Accéder à la méthode privée via reflection ou tester via logout
      await service.logout('identity-123', token);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:token:token-jti-123'),
        expect.objectContaining({
          blacklistedAt: expect.any(String),
        }),
        expect.objectContaining({
          prefix: 'auth:',
          ttl: expect.any(Number),
        }),
      );
    });

    it('should blacklist token with hash if no JTI', async () => {
      const token = 'token.without.jti';
      (jwtService.decode as jest.Mock).mockReturnValue({
        exp: Math.floor(Date.now() / 1000) + 3600,
        // Pas de jti
      });
      (redisCache.set as jest.Mock).mockResolvedValue(undefined);

      await service.logout('identity-123', token);

      expect(redisCache.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:token:'),
        expect.any(Object),
        expect.any(Object),
      );
    });
  });
});
