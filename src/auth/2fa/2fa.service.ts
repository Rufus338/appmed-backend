import { Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';

@Injectable()
export class TwoFactorAuthService {
  generateSecret(): string {
    return authenticator.generateSecret();
  }

  generateOtpAuthUrl(userEmail: string, secret: string): string {
    return authenticator.keyuri(userEmail, 'MediQora', secret);
  }

  verifyCode(secret: string, code: string): boolean {
    return authenticator.check(code, secret);
  }
}
