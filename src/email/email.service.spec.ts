import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { EmailToken } from './email-token.entity';
import { UserService } from '../user/user.service';
import { NotificationService } from '../notification/notification.service';

describe('EmailService', () => {
  let service: EmailService;
  let tokenRepo: {
    save: jest.Mock;
    findOne: jest.Mock;
    delete: jest.Mock;
  };
  let userService: {
    findByEmail: jest.Mock;
    markEmailVerified: jest.Mock;
  };
  let notificationService: {
    createNotification: jest.Mock;
  };

  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      RESEND_API_KEY: 're_test_123',
      SMTP_FROM: 'MediQora <contact@mediqora.org>',
    };

    tokenRepo = {
      save: jest.fn().mockResolvedValue(undefined),
      findOne: jest.fn(),
      delete: jest.fn().mockResolvedValue(undefined),
    };

    userService = {
      findByEmail: jest.fn(),
      markEmailVerified: jest.fn().mockResolvedValue(undefined),
    };

    notificationService = {
      createNotification: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        {
          provide: getRepositoryToken(EmailToken),
          useValue: tokenRepo,
        },
        {
          provide: UserService,
          useValue: userService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, string | undefined> = {
                FRONTEND_URL: 'http://localhost:5173',
                RESEND_API_KEY: process.env.RESEND_API_KEY,
                SMTP_FROM: process.env.SMTP_FROM,
              };
              return config[key];
            }),
          },
        },
        {
          provide: NotificationService,
          useValue: notificationService,
        },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('should send verification email through Resend when SMTP is unavailable', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email_123' }),
    });
    global.fetch = fetchMock as typeof fetch;

    userService.findByEmail.mockResolvedValue({
      id: 7,
      email: 'new@mediqora.org',
      username: 'newuser',
      emailVerified: false,
    } as any);

    await service.sendVerificationEmail('new@mediqora.org');

    expect(tokenRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        token: expect.any(String),
        user: { id: 7 },
        expiresAt: expect.any(Date),
      }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer re_test_123',
        }),
      }),
    );

    const requestInit = fetchMock.mock.calls[0][1] as RequestInit;
    const payload = JSON.parse(String(requestInit.body));

    expect(payload.from).toBe('MediQora <contact@mediqora.org>');
    expect(payload.to).toEqual(['new@mediqora.org']);
    expect(payload.subject).toBe('Vérifiez votre compte MediQora');
    expect(payload.html).toContain('/verify-email?token=');
    expect(notificationService.createNotification).toHaveBeenCalled();
  });

  it('should confirm email and clean up the verification token', async () => {
    const sendEmailSpy = jest
      .spyOn(service, 'sendEmail')
      .mockResolvedValue(true);

    tokenRepo.findOne.mockResolvedValue({
      id: 12,
      token: 'valid-token',
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 7,
        email: 'new@mediqora.org',
        username: 'newuser',
      },
    } as any);

    await service.confirmEmail('valid-token');

    expect(userService.markEmailVerified).toHaveBeenCalledWith(7);
    expect(tokenRepo.delete).toHaveBeenCalledWith(12);
    expect(sendEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@mediqora.org',
        subject: 'Bienvenue sur MediQora !',
      }),
    );
    expect(notificationService.createNotification).toHaveBeenCalled();
  });
});
