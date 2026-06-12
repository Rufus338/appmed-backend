import { Module, Logger } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { JwtModule } from '@nestjs/jwt';
import { ExportProcessor } from './processors/export.processor';
import { TransferProcessor } from './processors/transfer.processor';
import { NotificationProcessor } from './processors/notification.processor';
import { QueueService } from './queue.service';
import { QueueController } from './queue.controller';
import { EmailModule } from '../email/email.module';
import { PatientModule } from '../patient/patient.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { forwardRef } from '@nestjs/common';

@Module({
  imports: [
    // ✅ PHASE 6 — Bull queues (Redis requis — désactivé si REDIS_ENABLED != 'true')
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const redisHost = configService.get<string>('REDIS_HOST') || 'localhost';
        const redisEnabled = configService.get('REDIS_ENABLED') === 'true';
        return {
          redis: {
            host: redisHost,
            port: configService.get<number>('REDIS_PORT', 6379),
            password: configService.get<string | undefined>('REDIS_PASSWORD'),
            // Timeout court pour éviter les blocages si Redis n'est pas configuré
            connectTimeout: redisEnabled ? 10000 : 1000,
            maxRetriesPerRequest: redisEnabled ? 3 : 0,
            enableOfflineQueue: false,
            lazyConnect: !redisEnabled,
          },
          defaultJobOptions: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: true,
            removeOnFail: false,
          },
        };
      },
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: 'export' },
      { name: 'transfer' },
      { name: 'notification' },
    ),
    TypeOrmModule.forFeature([
      Consultation,
      Patient,
      Examen,
      DossierMedical,
      User,
      Staff,
      Identity,
      StaffMembership,
    ]),
    HttpModule,
    EmailModule,
    PatientModule,
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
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
              '1h',
          },
        } as any;
      },
    }),
  ],
  controllers: [QueueController],
  providers: [
    ExportProcessor,
    TransferProcessor,
    NotificationProcessor,
    QueueService,
    Logger,
  ],
  exports: [QueueService],
})
export class QueueModule {}
