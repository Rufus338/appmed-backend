import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { CacheModule } from '@nestjs/cache-manager';
import { Notification } from './notification.entity';
import { NotificationService } from './notification.service';
import { NotificationController } from './notification.controller';
import { NotificationGateway } from './notification.gateway';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { User } from '../user/user.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, User, Identity, StaffMembership]),
    // ✅ SÉCURITÉ/CORRECTIF: JwtModule DOIT être configuré avec le même secret
    // que les autres modules. Un `JwtModule` nu fournissait un JwtService sans
    // secret → SecureAuthGuard rejetait tout token ("Token invalide").
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) {
          throw new Error('JWT_SECRET is required');
        }
        return {
          secret,
          signOptions: {
            expiresIn:
              configService.get<string>('JWT_EXPIRATION') ||
              process.env.JWT_EXPIRATION ||
              '3600s',
          } as any,
        };
      },
    }),
    CacheModule.register(),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard (forwardRef pour éviter dépendance circulaire)
    forwardRef(() => StaffModule),
  ],
  controllers: [NotificationController],
  providers: [
    NotificationService,
    NotificationGateway,
    LegacyCompatibilityService,
  ],
  exports: [
    NotificationService,
    NotificationGateway,
    LegacyCompatibilityService,
  ],
})
export class NotificationModule {}
