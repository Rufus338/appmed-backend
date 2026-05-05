import { Module, forwardRef } from '@nestjs/common';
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
    JwtModule,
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
