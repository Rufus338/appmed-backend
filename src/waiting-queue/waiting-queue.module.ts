import { Module, Logger, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { WaitingQueueController } from './waiting-queue.controller';
import { WaitingQueueService } from './waiting-queue.service';
import { WaitingQueueGateway } from './waiting-queue.gateway';
import { WaitingQueue } from './waiting-queue.entity';
import { Patient } from '../patient/patient.entity';
import { Department } from '../department/department.entity';
import { User } from '../user/user.entity';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService, ConfigModule } from '@nestjs/config';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      WaitingQueue,
      Patient,
      Department,
      User,
      Identity,
      StaffMembership,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret:
          configService.get('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: { expiresIn: '1h' },
      }),
    }),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    CacheModule.register(),
  ],
  controllers: [WaitingQueueController],
  providers: [
    WaitingQueueService,
    WaitingQueueGateway,
    LegacyCompatibilityService,
    {
      provide: Logger,
      useValue: new Logger('WaitingQueueModule'),
    },
  ],
  exports: [WaitingQueueService, LegacyCompatibilityService],
})
export class WaitingQueueModule {}
