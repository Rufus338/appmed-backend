import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Department } from './department.entity';
import { DepartmentService } from './department.service';
import { DepartmentController } from './department.controller';
import { DepartmentSeeder } from './department.seeder';
import { DepartmentInitService } from './department.init.service';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Consultation } from '../consultation/consultation.entity';
import { WaitingQueue } from '../waiting-queue/waiting-queue.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Department,
      Hospitalization,
      Consultation,
      WaitingQueue,
      Identity,
      StaffMembership,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
  ],
  controllers: [DepartmentController],
  providers: [
    DepartmentService,
    DepartmentSeeder,
    DepartmentInitService,
    LegacyCompatibilityService,
  ],
  exports: [DepartmentService, DepartmentSeeder, LegacyCompatibilityService],
})
export class DepartmentModule {}
