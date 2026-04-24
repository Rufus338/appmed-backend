import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { User } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { SecurityModule } from '../security/security.module';
import { LoggerModule } from '../common/logger/logger.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { AdminLocalStructureGuard } from './guards/admin-local-structure.guard';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CloudflareR2Module } from '../cloudflare-r2/cloudflare-r2.module';
import { UploadModule } from '../upload/upload.module';
import { Subscription } from '../subscription/subscription.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      PasswordHistory,
      Identity,
      StaffMembership,
      Subscription,
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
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
          },
        } as any;
      },
    }),
    CloudflareR2Module,
    UploadModule,
    forwardRef(() => SecurityModule),
    AuditModule,
    forwardRef(() => NotificationModule), // Pour NotificationService
    LoggerModule,
  ],
  controllers: [UserController],
  providers: [UserService, AdminLocalStructureGuard],
  exports: [UserService],
})
export class UserModule {}
