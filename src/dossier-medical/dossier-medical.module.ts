import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { DossierMedicalService } from './dossier-medical.service';
import { DossierMedicalController } from './dossier-medical.controller';
import { StaffModule } from '../staff/staff.module';
import { User } from '../user/user.entity';
import { JwtModule } from '@nestjs/jwt';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([DossierMedical, Patient, User]),
    StaffModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
    AuthModule,
    UserModule,
  ],
  controllers: [DossierMedicalController],
  providers: [DossierMedicalService],
  exports: [DossierMedicalService],
})
export class DossierMedicalModule {}
