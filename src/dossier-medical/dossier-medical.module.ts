import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { DossierMedicalService } from './dossier-medical.service';
import { DossierMedicalController } from './dossier-medical.controller';
import { DossierMedicalAlternativeController } from './dossier-medical-alternative.controller';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { User } from '../user/user.entity';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DossierMedical,
      Patient,
      User,
      Identity,
      StaffMembership,
    ]),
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
              '3600s',
          },
        } as any;
      },
    }),
    AuthModule,
    UserModule,
  ],
  controllers: [DossierMedicalController, DossierMedicalAlternativeController],
  providers: [DossierMedicalService, LegacyCompatibilityService],
  exports: [DossierMedicalService, LegacyCompatibilityService],
})
export class DossierMedicalModule {}
