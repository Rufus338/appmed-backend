import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthAccount } from '../auth/entities/auth-account.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { ItSetting } from './entities/it-setting.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { ItController } from './it.controller';
import { ItService } from './it.service';

/**
 * 🖥️ ItModule — Espace informatique de la structure (hôpital).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([AuthAccount, Identity, StaffMembership, ItSetting]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is required');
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
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
  ],
  controllers: [ItController],
  providers: [ItService],
  exports: [ItService],
})
export class ItModule {}
