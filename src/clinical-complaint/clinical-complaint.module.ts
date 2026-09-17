import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ClinicalComplaint } from './clinical-complaint.entity';
import { ClinicalComplaintService } from './clinical-complaint.service';
import { ClinicalComplaintController } from './clinical-complaint.controller';
import { CataloguePlainte } from '../catalogue-plainte/catalogue-plainte.entity';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ClinicalComplaint, CataloguePlainte]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule),
    AuditModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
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
  controllers: [ClinicalComplaintController],
  providers: [ClinicalComplaintService, LegacyCompatibilityService],
  exports: [ClinicalComplaintService],
})
export class ClinicalComplaintModule {}
