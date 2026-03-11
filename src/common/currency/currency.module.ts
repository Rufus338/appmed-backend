import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CurrencyRate } from './currency-rate.entity';
import { CurrencyService } from './currency.service';
import { CurrencyController } from './currency.controller';
import { StaffModule } from '../../staff/staff.module';
import { SecurityModule } from '../../security/security.module';
import { StaffGuard } from '../../staff/staff.guard';
import { Identity } from '../../auth/entities/identity.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';

@Module({
  imports: [
    ConfigModule, // ✅ Pour ConfigService dans StaffGuard
    TypeOrmModule.forFeature([CurrencyRate, Identity, StaffMembership]),
    forwardRef(() => StaffModule), // ✅ Pour StaffService
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    // ✅ JwtModule pour le StaffGuard
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRATION', '1h'),
        } as any,
      }),
    }),
  ],
  providers: [
    CurrencyService,
    StaffGuard, // ✅ Fournir explicitement le guard avec ses dépendances
  ],
  controllers: [CurrencyController],
  exports: [CurrencyService],
})
export class CurrencyModule {}

