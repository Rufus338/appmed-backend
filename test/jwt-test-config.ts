import { JwtModuleAsyncOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

export const getJwtTestConfig = (): JwtModuleAsyncOptions => ({
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => ({
    secret:
      configService.get<string>('JWT_SECRET') ||
      'test-jwt-secret-for-integration-tests',
    signOptions: {
      expiresIn: configService.get<string>('JWT_EXPIRATION_TIME') || '15m',
    },
  }),
});

export const getJwtTestConfigSync = () => ({
  secret: 'test-jwt-secret-for-integration-tests',
  signOptions: {
    expiresIn: '15m',
  },
});
