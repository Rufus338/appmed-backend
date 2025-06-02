import { Test, TestingModule } from '@nestjs/testing';
import { TwoFactorAuthService } from './2fa.service';
import { authenticator } from 'otplib';

// Mock otplib car nous ne voulons pas dépendre de sa logique interne exacte dans nos tests unitaires de service
// ou générer de vrais secrets/codes à chaque fois.
jest.mock('otplib', () => ({
  authenticator: {
    generateSecret: jest.fn(),
    keyuri: jest.fn(),
    check: jest.fn(),
  },
}));

describe('TwoFactorAuthService', () => {
  let service: TwoFactorAuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [TwoFactorAuthService],
    }).compile();

    service = module.get<TwoFactorAuthService>(TwoFactorAuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateSecret', () => {
    it('should call authenticator.generateSecret and return its result', () => {
      const mockSecret = 'MOCKSECRET123456789';
      (authenticator.generateSecret as jest.Mock).mockReturnValue(mockSecret);
      expect(service.generateSecret()).toBe(mockSecret);
      expect(authenticator.generateSecret).toHaveBeenCalledTimes(1);
    });
  });

  describe('generateOtpAuthUrl', () => {
    it('should call authenticator.keyuri with correct parameters and return its result', () => {
      const mockUrl = 'otpauth://mockurl';
      const userEmail = 'test@example.com';
      const secret = 'MOCKSECRET';
      (authenticator.keyuri as jest.Mock).mockReturnValue(mockUrl);
      expect(service.generateOtpAuthUrl(userEmail, secret)).toBe(mockUrl);
      expect(authenticator.keyuri).toHaveBeenCalledWith(userEmail, 'AppMed', secret);
    });
  });

  describe('verifyCode', () => {
    it('should call authenticator.check with correct parameters and return true for a valid code', () => {
      const secret = 'MOCKSECRET';
      const code = '123456';
      (authenticator.check as jest.Mock).mockReturnValue(true);
      expect(service.verifyCode(secret, code)).toBe(true);
      expect(authenticator.check).toHaveBeenCalledWith(code, secret);
    });

    it('should return false for an invalid code', () => {
      const secret = 'MOCKSECRET';
      const code = '654321';
      (authenticator.check as jest.Mock).mockReturnValue(false);
      expect(service.verifyCode(secret, code)).toBe(false);
    });
  });
}); 