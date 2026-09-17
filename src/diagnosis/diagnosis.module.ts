import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DiagnosisDictionary } from './diagnosis-dictionary.entity';
import { DiagnosisDictionaryService } from './diagnosis-dictionary.service';
import { DiagnosisDictionaryController } from './diagnosis-dictionary.controller';
import { User } from '../user/user.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DiagnosisDictionary,
      User,
      Identity,
      StaffMembership,
    ]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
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
  ],
  controllers: [DiagnosisDictionaryController],
  providers: [DiagnosisDictionaryService, LegacyCompatibilityService],
  exports: [DiagnosisDictionaryService],
})
export class DiagnosisModule {}
