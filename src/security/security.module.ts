// src/security/security.module.ts
import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserModule } from '../user/user.module';
import { HashService } from './hash.service';
import { TokenRevocationGuard } from './guards/token-revocation.guard';
import { User } from '../user/user.entity';

@Module({
  imports: [
    ConfigModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret: cs.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: cs.get<string>('JWT_EXPIRATION') },
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([User]),
    forwardRef(() => UserModule), // <-- MODIFIE ICI
  ],
  providers: [
    HashService,
    {
      provide: APP_GUARD,
      useClass: TokenRevocationGuard,
    },
  ],
  exports: [HashService],
})
export class SecurityModule {}
