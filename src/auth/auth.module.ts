// ---------- src/auth/auth.module.ts ----------
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RefreshStrategy } from './strategies/refresh-token.strategy';
import { TokenRevocationGuard } from '../security/guards/token-revocation.guard';
import { User } from '../user/user.entity';
import { UserModule } from '../user/user.module';
import { SecurityModule } from '../security/security.module';
import { LoggerModule } from '../common/logger/logger.module';
import { TwoFactorAuthModule } from './2fa/2fa.module';
import { AppLogger } from '../common/logger/logger.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt', session: false }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret: cs.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: cs.get<string>('JWT_EXPIRES_IN') },
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([User]),
    UserModule,
    SecurityModule,
    TwoFactorAuthModule,
    LoggerModule, // <-- Ajoute ceci !// ensure repository available
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, RefreshStrategy, TokenRevocationGuard, AppLogger],
  exports: [AuthService],
})
export class AuthModule {}
