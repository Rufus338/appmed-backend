import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { IAController } from './ia.controller';
import { IAService } from './ia.service';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { ConsultationModule } from '../consultation/consultation.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { SubscriptionModule } from '../subscription/subscription.module';
import { QuotaModule } from '../quota/quota.module';
import { DeploymentModule } from '../deployment/deployment.module';

// Entités nécessaires
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Consultation,
      Examen,
      DossierMedical,
      Patient,
      Identity,
      StaffMembership,
    ]),
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'dev-secret'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '3600s'),
        } as any,
      }),
      inject: [ConfigService],
    }),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
    forwardRef(() => ConsultationModule),
    forwardRef(() => SubscriptionModule),
    QuotaModule,
    forwardRef(() => DeploymentModule),
  ],
  controllers: [IAController],
  providers: [IAService, LegacyCompatibilityService],
  exports: [IAService, LegacyCompatibilityService],
})
export class IAModule {}
