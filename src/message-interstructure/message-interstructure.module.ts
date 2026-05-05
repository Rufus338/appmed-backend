// src/message-interstructure/message-interstructure.module.ts

import { CacheModule } from '@nestjs/cache-manager';
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageInterStructure } from './message-interstructure.entity';
import { MessageInterStructureService } from './message-interstructure.service';
import { MessageInterStructureController } from './message-interstructure.controller';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { NotificationModule } from '../notification/notification.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MessageInterStructure,
      User,
      Patient,
      Consultation,
      Examen,
      Ordonnance,
      Hospitalization,
      Identity,
      StaffMembership,
    ]),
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
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    NotificationModule,
    CacheModule.register(),
  ],
  controllers: [MessageInterStructureController],
  providers: [MessageInterStructureService],
  exports: [MessageInterStructureService],
})
export class MessageInterStructureModule {}
