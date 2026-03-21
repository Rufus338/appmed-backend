import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SecureAuthGuard } from './secure-auth.guard';
import { Identity } from '../../auth/entities/identity.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { AccessDecisionService } from '../access-decision.service';
import { BreakGlassService } from '../break-glass.service';
import {
  CredentialStatus,
  CredentialType,
} from '../../auth/entities/professional-credential.entity';

describe('SecureAuthGuard', () => {
  let guard: SecureAuthGuard;
  let jwtService: JwtService;
  let identityRepository: Repository<Identity>;
  let membershipRepository: Repository<StaffMembership>;
  let accessDecisionService: AccessDecisionService;
  let breakGlassService: BreakGlassService;
  let reflector: Reflector;

  const mockCredential = {
    id: 'cred-1',
    identityId: 'identity-123',
    type: CredentialType.MEDICAL,
    licenseNumber: 'LIC-123',
    issuingAuthority: 'Medical Board',
    country: 'US',
    validFrom: new Date(),
    validTo: new Date('2025-12-31'),
    status: CredentialStatus.ACTIVE,
    verified: true,
    verifiedBy: 'verifier-1',
    verifiedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    validateCredential: jest.fn(),
    isCurrentlyValid: jest.fn().mockReturnValue(true),
    isExpiringSoon: jest.fn().mockReturnValue(false),
    markAsVerified: jest.fn(),
    revoke: jest.fn(),
    suspend: jest.fn(),
    reactivate: jest.fn(),
    getAuthorizationLevel: jest.fn().mockReturnValue(5),
    exportData: jest.fn().mockReturnValue({}),
    identity: {} as Identity,
    createdBy: undefined,
    updatedBy: undefined,
    verificationNotes: undefined,
    verificationMethod: undefined,
    attachmentUrl: undefined,
    attachmentHash: undefined,
    specialization: undefined,
    numeroOrdre: undefined,
    description: undefined,
  };

  const mockIdentity: Partial<Identity> = {
    id: 'identity-123',
    canAccessSensitiveData: jest.fn().mockReturnValue(true),
    getActiveCredentials: jest.fn().mockReturnValue([mockCredential]),
    credentials: [mockCredential],
    verified: true,
    dataProcessingConsent: true,
    deletionRequested: false,
  };

  const mockMembership: Partial<StaffMembership> = {
    id: 'membership-123',
    identityId: 'identity-123',
    structureId: 'structure-123',
    status: MembershipStatus.ACTIVE,
    isCurrentlyActive: jest.fn().mockReturnValue(true),
    getActiveRoles: jest.fn().mockReturnValue([]),
    getMaxAuthorizationLevel: jest.fn().mockReturnValue(5),
  };

  const mockExecutionContext = (token?: string, headers: any = {}) =>
    ({
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({
          headers: {
            authorization: token ? `Bearer ${token}` : undefined,
            ...headers,
          },
          ip: '127.0.0.1',
          url: '/test',
          method: 'GET',
          params: {},
          query: {},
          body: {},
          get: jest.fn((header: string) => headers[header] || ''),
        }),
      }),
      getHandler: jest.fn().mockReturnValue(() => {}),
      getClass: jest.fn().mockReturnValue(class {}),
    }) as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SecureAuthGuard,
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
            getAllAndOverride: jest.fn().mockReturnValue(false),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn().mockResolvedValue({}),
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
          provide: AccessDecisionService,
          useValue: {
            decide: jest.fn(),
          },
        },
        {
          provide: BreakGlassService,
          useValue: {
            isBreakGlassActive: jest.fn().mockReturnValue(false),
            getActiveSessions: jest.fn().mockReturnValue([]),
            recordBreakGlassAction: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<SecureAuthGuard>(SecureAuthGuard);
    jwtService = module.get<JwtService>(JwtService);
    identityRepository = module.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );
    membershipRepository = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    accessDecisionService = module.get<AccessDecisionService>(
      AccessDecisionService,
    );
    breakGlassService = module.get<BreakGlassService>(BreakGlassService);
    reflector = module.get<Reflector>(Reflector);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should throw UnauthorizedException if no token', async () => {
    const context = mockExecutionContext();
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if token is invalid', async () => {
    const error = new Error('Invalid token');
    error.name = 'JsonWebTokenError';
    (jwtService.verify as jest.Mock).mockRejectedValue(error);
    const context = mockExecutionContext('invalid.token');
    try {
      await guard.canActivate(context);
      fail('Should have thrown UnauthorizedException');
    } catch (err) {
      expect(err).toBeInstanceOf(UnauthorizedException);
      expect((err as UnauthorizedException).message).toBe('Token invalide');
    }
  });

  it('should throw UnauthorizedException if token is expired', async () => {
    const error = new Error('Token expired');
    error.name = 'TokenExpiredError';
    (jwtService.verify as jest.Mock).mockRejectedValue(error);
    const context = mockExecutionContext('expired.token');
    try {
      await guard.canActivate(context);
      fail('Should have thrown UnauthorizedException');
    } catch (err) {
      expect(err).toBeInstanceOf(UnauthorizedException);
      expect((err as UnauthorizedException).message).toBe('Token expiré');
    }
  });

  it('should throw UnauthorizedException if identity not found', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(null);
    const context = mockExecutionContext('valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if identity cannot access sensitive data', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue({
      ...mockIdentity,
      canAccessSensitiveData: jest.fn().mockReturnValue(false),
    });
    const context = mockExecutionContext('valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if membership not found', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(mockIdentity);
    (membershipRepository.findOne as jest.Mock).mockResolvedValue(null);
    const context = mockExecutionContext('valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if membership is not active', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(mockIdentity);
    (membershipRepository.findOne as jest.Mock).mockResolvedValue({
      ...mockMembership,
      isCurrentlyActive: jest.fn().mockReturnValue(false),
    });
    const context = mockExecutionContext('valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if access decision denies', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(mockIdentity);
    (membershipRepository.findOne as jest.Mock).mockResolvedValue(
      mockMembership,
    );
    (accessDecisionService.decide as jest.Mock).mockResolvedValue({
      allowed: false,
      reason: 'Access denied',
    });
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const context = mockExecutionContext('valid.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should allow access if all checks pass', async () => {
    (jwtService.verify as jest.Mock).mockResolvedValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(mockIdentity);
    (membershipRepository.findOne as jest.Mock).mockResolvedValue(
      mockMembership,
    );
    (accessDecisionService.decide as jest.Mock).mockResolvedValue({
      allowed: true,
      reason: 'Access granted',
    });
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const context = mockExecutionContext('valid.token');
    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should validate token binding for device fingerprint', async () => {
    (jwtService.verify as jest.Mock).mockReturnValue({
      sub: 'identity-123',
      membershipId: 'membership-123',
      deviceFingerprint: 'fingerprint-123',
    });
    (identityRepository.findOne as jest.Mock).mockResolvedValue(mockIdentity);
    (membershipRepository.findOne as jest.Mock).mockResolvedValue(
      mockMembership,
    );
    (accessDecisionService.decide as jest.Mock).mockResolvedValue({
      allowed: true,
    });
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const context = mockExecutionContext('valid.token', {
      'X-Device-Fingerprint': 'different-fingerprint',
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
