import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UserService } from '../user/user.service';
import { HashService } from '../security/hash.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import { TwoFactorAuthService } from './2fa/2fa.service';
import { EmailService } from '../email/email.service';
import { NotificationService } from '../notification/notification.service';
import { AuditService } from '../audit/audit.service';
import { UnauthorizedException } from '@nestjs/common';

describe('AuthService', () => {
  let service: AuthService;
  let userService: jest.Mocked<UserService>;
  let hashService: jest.Mocked<HashService>;
  let emailService: jest.Mocked<EmailService>;
  let notificationService: jest.Mocked<NotificationService>;
  let auditService: jest.Mocked<AuditService>;
  let configService: jest.Mocked<ConfigService>;
  let twoFactorAuthService: jest.Mocked<TwoFactorAuthService>;

  const mockUser = {
    id: 1,
    email: 'test@example.com',
    username: 'testuser',
    hashedPassword: 'hashed_password',
    isActive: true,
    isDeleted: false,
    emailVerified: true,
    isTwoFactorEnabled: false,
    currentRefreshTokenJti: 'old-jti',
    revokedRefreshTokenJtis: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UserService,
          useValue: {
            create: jest.fn(),
            findByEmail: jest.fn(),
            findUserById: jest.fn(),
            updateRefreshTokens: jest.fn(),
            generatePasswordResetToken: jest.fn(),
            resetPassword: jest.fn(),
            changePassword: jest.fn(),
          },
        },
        {
          provide: HashService,
          useValue: {
            hash: jest.fn(),
            compare: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock-jwt-token'),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: { [key: string]: string } = {
                JWT_REFRESH_SECRET: 'test-refresh-secret',
                JWT_REFRESH_EXPIRES_IN: '7d',
                REQUIRE_EMAIL_VERIFICATION: 'false',
              };
              return config[key];
            }),
          },
        },
        {
          provide: AppLogger,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
          },
        },
        {
          provide: TwoFactorAuthService,
          useValue: {
            verifyCode: jest.fn(),
          },
        },
        {
          provide: EmailService,
          useValue: {
            sendVerificationEmail: jest.fn(),
            sendPasswordResetEmail: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            createNotification: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userService = module.get(UserService) as jest.Mocked<UserService>;
    hashService = module.get(HashService) as jest.Mocked<HashService>;
    emailService = module.get(EmailService) as jest.Mocked<EmailService>;
    notificationService = module.get(
      NotificationService,
    ) as jest.Mocked<NotificationService>;
    auditService = module.get(AuditService) as jest.Mocked<AuditService>;
    configService = module.get(ConfigService) as jest.Mocked<ConfigService>;
    twoFactorAuthService = module.get(
      TwoFactorAuthService,
    ) as jest.Mocked<TwoFactorAuthService>;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('signup', () => {
    it('should create user without sending verification email (différé après approbation)', async () => {
      const createUserDto = {
        email: 'test@example.com',
        password: 'Test1234@pass',
        username: 'testuser',
        country: 'CD',
        city: 'Kinshasa',
        legalName: 'Test Structure',
        registrationNumber: 'REG-001',
        structureType: 'HOSPITAL' as any,
        legalForm: 'SARL' as any,
        address: '123 Test Street',
        phone: '+243900000000',
      };

      userService.create.mockResolvedValue(mockUser as any);
      emailService.sendVerificationEmail.mockResolvedValue(undefined);
      notificationService.createNotification.mockResolvedValue(
        undefined as any,
      );
      auditService.logAsync.mockResolvedValue({} as any);

      const result = await service.signup(createUserDto);

      expect(result).toEqual(mockUser);
      expect(userService.create).toHaveBeenCalledWith(createUserDto);
      // ✅ PHASE 2: L'email de vérification n'est plus envoyé à l'inscription,
      // il est différé après l'approbation manuelle par un admin.
      expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
      // ✅ La notification de création de compte est toujours envoyée
      expect(notificationService.createNotification).toHaveBeenCalled();
      expect(auditService.logAsync).toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should login user successfully', async () => {
      const loginDto = { email: 'test@example.com', password: 'password123' };

      userService.findByEmail.mockResolvedValue(mockUser as any);
      hashService.compare.mockResolvedValue(true);
      userService.updateRefreshTokens.mockResolvedValue(undefined);

      const result = await service.login(loginDto);

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(userService.findByEmail).toHaveBeenCalledWith(loginDto.email);
      expect(hashService.compare).toHaveBeenCalledWith(
        loginDto.password,
        mockUser.hashedPassword,
      );
    });

    it('should throw UnauthorizedException for invalid credentials', async () => {
      const loginDto = { email: 'test@example.com', password: 'wrongpassword' };

      userService.findByEmail.mockResolvedValue(mockUser as any);
      hashService.compare.mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when password hash verification fails unexpectedly', async () => {
      const loginDto = { email: 'test@example.com', password: 'password123' };

      userService.findByEmail.mockResolvedValue(mockUser as any);
      hashService.compare.mockRejectedValue(new Error('invalid bcrypt hash'));

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.login(loginDto)).rejects.toThrow(
        'Email ou mot de passe incorrect',
      );
    });

    it('should throw UnauthorizedException for inactive user', async () => {
      const loginDto = { email: 'test@example.com', password: 'password123' };
      const inactiveUser = { ...mockUser, isActive: false };

      userService.findByEmail.mockResolvedValue(inactiveUser as any);
      hashService.compare.mockResolvedValue(true);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if email not verified and REQUIRE_EMAIL_VERIFICATION is true', async () => {
      const loginDto = { email: 'test@example.com', password: 'password123' };
      const unverifiedUser = { ...mockUser, emailVerified: false };

      configService.get.mockImplementation((key: string) => {
        if (key === 'REQUIRE_EMAIL_VERIFICATION') return 'true';
        if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret';
        if (key === 'JWT_REFRESH_EXPIRES_IN') return '7d';
        return undefined;
      });

      userService.findByEmail.mockResolvedValue(unverifiedUser as any);
      hashService.compare.mockResolvedValue(true);

      await expect(service.login(loginDto)).rejects.toThrow(
        new UnauthorizedException(
          'Veuillez vérifier votre adresse email avant de vous connecter. Consultez votre boîte mail.',
        ),
      );
    });

    it('should still reject login if email not verified and REQUIRE_EMAIL_VERIFICATION is false', async () => {
      const loginDto = { email: 'test@example.com', password: 'password123' };
      const unverifiedUser = { ...mockUser, emailVerified: false };

      configService.get.mockImplementation((key: string) => {
        if (key === 'REQUIRE_EMAIL_VERIFICATION') return 'false';
        if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret';
        if (key === 'JWT_REFRESH_EXPIRES_IN') return '7d';
        return undefined;
      });

      userService.findByEmail.mockResolvedValue(unverifiedUser as any);
      hashService.compare.mockResolvedValue(true);

      await expect(service.login(loginDto)).rejects.toThrow(
        new UnauthorizedException(
          'Veuillez vérifier votre adresse email avant de vous connecter. Consultez votre boîte mail.',
        ),
      );
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      const userId = 1;
      const oldPassword = 'OldPass123@';
      const newPassword = 'NewPass123@';

      userService.changePassword.mockResolvedValue(undefined);
      userService.findUserById.mockResolvedValue(mockUser as any);
      notificationService.createNotification.mockResolvedValue(
        undefined as any,
      );
      auditService.logAsync.mockResolvedValue({} as any);

      await service.changePassword(userId, oldPassword, newPassword);

      expect(userService.changePassword).toHaveBeenCalledWith(
        userId,
        oldPassword,
        newPassword,
      );
      expect(notificationService.createNotification).toHaveBeenCalled();
      expect(auditService.logAsync).toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('should reset password successfully', async () => {
      const token = 'valid-reset-token';
      const newPassword = 'NewPass123@';

      userService.resetPassword.mockResolvedValue(true);

      const result = await service.resetPassword(token, newPassword);

      expect(result).toBe(true);
      expect(userService.resetPassword).toHaveBeenCalledWith(
        token,
        newPassword,
      );
    });
  });

  describe('forgotPassword', () => {
    it('should send password reset email', async () => {
      const email = 'test@example.com';
      const resetToken = 'reset-token-123';

      userService.generatePasswordResetToken.mockResolvedValue(resetToken);
      emailService.sendPasswordResetEmail.mockResolvedValue(undefined);

      await service.forgotPassword(email);

      expect(userService.generatePasswordResetToken).toHaveBeenCalledWith(
        email,
      );
      expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        email,
        resetToken,
      );
    });

    it('should not reveal if email does not exist', async () => {
      const email = 'nonexistent@example.com';

      userService.generatePasswordResetToken.mockResolvedValue(null);

      await service.forgotPassword(email);

      expect(userService.generatePasswordResetToken).toHaveBeenCalledWith(
        email,
      );
      expect(emailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });
  });

  describe('2FA challenge (sécurité)', () => {
    const twoFaUser = {
      ...mockUser,
      id: 1,
      isTwoFactorEnabled: true,
      twoFactorSecret: 'TOTP-SECRET',
    };

    it('refuse /2fa/login sans challenge actif (anti-brute-force)', async () => {
      await expect(
        service.loginWith2fa(999, '123456'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('autorise après un login mot de passe lorsque le 2FA est activé', async () => {
      const twoFactorService = twoFactorAuthService;
      twoFactorService.verifyCode.mockReturnValue(true);
      userService.findByEmail.mockResolvedValue(twoFaUser as any);
      userService.findUserById.mockResolvedValue(twoFaUser as any);
      userService.updateRefreshTokens.mockResolvedValue(undefined);
      hashService.compare.mockResolvedValue(true);

      const step1 = await service.login({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(step1).toEqual({ twoFactorRequired: true, userId: 1 });

      const result = await service.loginWith2fa(1, '123456');
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
    });

    it('invalide le challenge après trop de codes 2FA invalides', async () => {
      const twoFactorService = twoFactorAuthService;
      twoFactorService.verifyCode.mockReturnValue(false);
      userService.findByEmail.mockResolvedValue(twoFaUser as any);
      userService.findUserById.mockResolvedValue(twoFaUser as any);
      userService.updateRefreshTokens.mockResolvedValue(undefined);
      hashService.compare.mockResolvedValue(true);

      await service.login({
        email: 'test@example.com',
        password: 'password123',
      });

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await expect(service.loginWith2fa(1, '000000')).rejects.toThrow(
          UnauthorizedException,
        );
      }

      // Le challenge est détruit : même un code correct ne passe plus.
      twoFactorService.verifyCode.mockReturnValue(true);
      await expect(service.loginWith2fa(1, '123456')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
