import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

export const TestJwtModule = JwtModule.registerAsync({
  imports: [ConfigModule],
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

export const createTestJwtConfig = () => ({
  secret: 'test-jwt-secret-for-integration-tests',
  signOptions: {
    expiresIn: '15m',
  },
});
