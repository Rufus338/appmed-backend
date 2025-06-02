import { Module } from '@nestjs/common';
import { TwoFactorAuthService } from './2fa.service';
import { TwoFactorAuthController } from './2fa.controller';
import { UserModule } from '../../user/user.module';

@Module({
  imports: [UserModule],
  providers: [TwoFactorAuthService],
  controllers: [TwoFactorAuthController],
  exports: [TwoFactorAuthService],
})
export class TwoFactorAuthModule {}
