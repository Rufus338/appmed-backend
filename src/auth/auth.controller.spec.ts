import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EnhancedAuthService } from './auth.service.enhanced';
import { AuthSecureService } from './services/auth-secure.service';
import {
  AccessDecisionService,
  ClientInfo,
} from '../security/access-decision.service';
import { StaffGuard } from '../staff/staff.guard';
import { StaffService } from '../staff/staff.service';
import { UserService } from '../user/user.service';
import { UploadService } from '../upload/upload.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;
  let enhancedAuth: EnhancedAuthService;
  let authSecure: AuthSecureService;
  let jwtService: JwtService;
  let userService: jest.Mocked<UserService>;

  const mockClientInfo: ClientInfo = {
    ipAddress: '127.0.0.1',
    userAgent: 'Mozilla/5.0',
    deviceFingerprint: 'fingerprint-123',
    sessionId: 'session-123',
    timestamp: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          {
            ttl: 60000,
            limit: 10,
          },
        ]),
      ],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            login: jest.fn(),
            signup: jest.fn(),
            revoke: jest.fn(),
            refreshTokens: jest.fn(),
          },
        },
        {
          provide: EnhancedAuthService,
          useValue: {
            refreshTokens: jest.fn(),
          },
        },
        {
          provide: AuthSecureService,
          useValue: {
            login: jest.fn(),
            selectStructure: jest.fn(),
            refreshTokens: jest.fn(),
            logout: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
            sign: jest.fn(),
            decode: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_REFRESH_SECRET') {
                return 'test-refresh-secret';
              }
              return undefined;
            }),
          },
        },
        {
          provide: StaffService,
          useValue: {},
        },
        {
          provide: UserService,
          useValue: {
            findByEmail: jest.fn(),
            getSubscriptionSummary: jest.fn(),
          },
        },
        {
          provide: UploadService,
          useValue: {
            uploadFile: jest.fn(),
          },
        },
        {
          provide: APP_GUARD,
          useClass: ThrottlerGuard,
        },
      ],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({
        canActivate: jest.fn(() => true),
      })
      .overrideGuard(StaffGuard)
      .useValue({
        canActivate: jest.fn(() => true),
      })
      .compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
    enhancedAuth = module.get<EnhancedAuthService>(EnhancedAuthService);
    authSecure = module.get<AuthSecureService>(AuthSecureService);
    jwtService = module.get<JwtService>(JwtService);
    userService = module.get(UserService) as jest.Mocked<UserService>;
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('refresh', () => {
    it('should refresh tokens using new system only', async () => {
      const refreshToken = 'refresh.token';
      const mockRequest = {
        ip: '127.0.0.1',
        connection: { remoteAddress: '127.0.0.1' },
        get: jest.fn((header: string) => {
          if (header === 'User-Agent') return 'Mozilla/5.0';
          if (header === 'X-Device-Fingerprint') return 'fingerprint-123';
          if (header === 'X-Session-ID') return 'session-123';
          return '';
        }),
      };

      const mockPayload = {
        membershipId: 'member-123',
        sub: 'identity-123',
        type: 'staff',
      };

      (jwtService.verify as jest.Mock).mockReturnValue(mockPayload);

      const mockResult = {
        accessToken: 'new.access.token',
        refreshToken: 'new.refresh.token',
        expiresIn: 3600,
      };

      (authSecure.refreshTokens as jest.Mock).mockResolvedValue(mockResult);

      const result = await controller.refresh(
        { refresh_token: refreshToken },
        mockRequest as any,
      );

      expect(result).toEqual({
        access_token: 'new.access.token',
        refresh_token: 'new.refresh.token',
        token_type: 'Bearer',
        expires_in: 3600,
      });
      expect(authSecure.refreshTokens).toHaveBeenCalledWith(
        refreshToken,
        expect.objectContaining({
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla/5.0',
          deviceFingerprint: 'fingerprint-123',
          sessionId: 'session-123',
        }),
      );
    });

    it('should throw UnauthorizedException if refresh fails', async () => {
      const refreshToken = 'invalid.token';
      const mockRequest = {
        ip: '127.0.0.1',
        get: jest.fn(() => ''),
      };

      (authSecure.refreshTokens as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Refresh token invalide'),
      );

      await expect(
        controller.refresh({ refresh_token: refreshToken }, mockRequest as any),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('unifiedLogout', () => {
    it('should logout using new system with identityId', async () => {
      const mockRequest = {
        user: {
          sub: 'identity-123',
          membershipId: 'membership-123',
        },
        headers: {
          authorization: 'Bearer access.token',
        },
      };

      (authSecure.logout as jest.Mock).mockResolvedValue(undefined);

      const result = await controller.unifiedLogout(mockRequest as any);

      expect(result).toEqual({ message: 'Déconnexion réussie' });
      expect(authSecure.logout).toHaveBeenCalledWith(
        'identity-123',
        'access.token',
      );
    });

    it('should throw BadRequestException if identityId is missing', async () => {
      const mockRequest = {
        user: {
          // Pas de sub ni identityId
        },
        headers: {
          authorization: 'Bearer access.token',
        },
      };

      await expect(
        controller.unifiedLogout(mockRequest as any),
      ).rejects.toThrow(BadRequestException);
      await expect(
        controller.unifiedLogout(mockRequest as any),
      ).rejects.toThrow('Token invalide: format non reconnu');
    });

    it('should use identityId from sub if identityId not present', async () => {
      const mockRequest = {
        user: {
          membershipId: 'member-123',
          sub: 'identity-123',
          // Pas de identityId mais sub et membershipId présents
        },
        headers: {
          authorization: 'Bearer access.token',
        },
      };

      (authSecure.logout as jest.Mock).mockResolvedValue(undefined);

      const result = await controller.unifiedLogout(mockRequest as any);

      expect(result).toEqual({ message: 'Déconnexion réussie' });
      expect(authSecure.logout).toHaveBeenCalledWith(
        'identity-123',
        'access.token',
      );
    });
  });

  describe('unifiedLogin', () => {
    it('should call AuthSecureService.login with clientInfo', async () => {
      const loginDto = {
        email: 'test@example.com',
        password: 'password123',
      };
      const mockRequest = {
        ip: '127.0.0.1',
        get: jest.fn((header: string) => {
          if (header === 'User-Agent') return 'Mozilla/5.0';
          if (header === 'X-Device-Fingerprint') return 'fingerprint-123';
          if (header === 'X-Session-ID') return 'session-123';
          return '';
        }),
      };

      const mockResult = {
        tempToken: 'temp.token',
        availableStructures: [],
        requiresStructureSelection: true,
      };

      (authSecure.login as jest.Mock).mockResolvedValue(mockResult);

      const result = await controller.unifiedLogin(
        loginDto,
        mockRequest as any,
      );

      expect(result).toEqual(mockResult);
      expect(authSecure.login).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        clientInfo: expect.objectContaining({
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla/5.0',
          deviceFingerprint: 'fingerprint-123',
          sessionId: 'session-123',
        }),
      });
    });

    it('should return user tokens even if subscription enrichment fails', async () => {
      const loginDto = {
        email: 'test@example.com',
        password: 'password123',
      };
      const mockRequest = {
        ip: '127.0.0.1',
        get: jest.fn((header: string) => {
          if (header === 'User-Agent') return 'Mozilla/5.0';
          if (header === 'X-Device-Fingerprint') return 'fingerprint-123';
          if (header === 'X-Session-ID') return 'session-123';
          return '';
        }),
      };

      (authSecure.login as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Email ou mot de passe incorrect'),
      );
      (authService.login as jest.Mock).mockResolvedValue({
        accessToken: 'user.access.token',
        refreshToken: 'user.refresh.token',
      });
      (userService.findByEmail as jest.Mock).mockResolvedValue({
        id: 42,
        publicId: 'usr-public-42',
        email: 'test@example.com',
        role: 'USER',
        legalName: 'Structure Test',
        registrationNumber: 'REG-42',
        structureType: 'HOSPITAL',
        legalForm: 'SARL',
        address: 'Kinshasa',
        phone: '+243900000000',
        country: 'CD',
        city: 'Kinshasa',
      });
      (userService.getSubscriptionSummary as jest.Mock).mockRejectedValue(
        new Error('subscription lookup failed'),
      );

      const result = await controller.unifiedLogin(
        loginDto,
        mockRequest as any,
      );

      expect(result).toEqual(
        expect.objectContaining({
          requiresStructureSelection: false,
          access_token: 'user.access.token',
          refresh_token: 'user.refresh.token',
          user_type: 'user',
          user: expect.objectContaining({
            id: 42,
            email: 'test@example.com',
            role: 'USER',
            subscription: undefined,
          }),
        }),
      );
    });

    it('should return a minimal user payload if profile enrichment fails entirely', async () => {
      const loginDto = {
        email: 'test@example.com',
        password: 'password123',
      };
      const mockRequest = {
        ip: '127.0.0.1',
        get: jest.fn((header: string) => {
          if (header === 'User-Agent') return 'Mozilla/5.0';
          if (header === 'X-Device-Fingerprint') return 'fingerprint-123';
          if (header === 'X-Session-ID') return 'session-123';
          return '';
        }),
      };

      (authSecure.login as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Email ou mot de passe incorrect'),
      );
      (authService.login as jest.Mock).mockResolvedValue({
        accessToken: 'user.access.token',
        refreshToken: 'user.refresh.token',
      });
      (userService.findByEmail as jest.Mock).mockRejectedValue(
        new Error('user lookup failed'),
      );
      (jwtService.decode as jest.Mock).mockReturnValue({
        sub: 42,
        userId: 42,
        email: 'test@example.com',
        role: 'USER',
      });

      const result = await controller.unifiedLogin(
        loginDto,
        mockRequest as any,
      );

      expect(result).toEqual(
        expect.objectContaining({
          requiresStructureSelection: false,
          access_token: 'user.access.token',
          refresh_token: 'user.refresh.token',
          user_type: 'user',
          user: {
            id: 42,
            email: 'test@example.com',
            role: 'USER',
          },
        }),
      );
    });
  });

  describe('selectStructure', () => {
    it('should call AuthSecureService.selectStructure with clientInfo', async () => {
      const body = {
        tempToken: 'temp.token',
        membershipId: 'membership-123',
      };
      const mockRequest = {
        ip: '127.0.0.1',
        get: jest.fn((header: string) => {
          if (header === 'User-Agent') return 'Mozilla/5.0';
          if (header === 'X-Device-Fingerprint') return 'fingerprint-123';
          if (header === 'X-Session-ID') return 'session-123';
          return '';
        }),
      };

      const mockResult = {
        accessToken: 'access.token',
        refreshToken: 'refresh.token',
        expiresIn: 3600,
        identity: {} as any,
        membership: {} as any,
        permissions: [],
      };

      (authSecure.selectStructure as jest.Mock).mockResolvedValue(mockResult);

      const result = await controller.selectStructure(body, mockRequest as any);

      expect(result).toEqual(mockResult);
      expect(authSecure.selectStructure).toHaveBeenCalledWith({
        tempToken: 'temp.token',
        membershipId: 'membership-123',
        clientInfo: expect.objectContaining({
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla/5.0',
          deviceFingerprint: 'fingerprint-123',
          sessionId: 'session-123',
        }),
      });
    });
  });
});
