// src/ordonnance/ordonnance.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';
import { OrdonnanceService } from './ordonnance.service';
import { OrdonnanceController } from './ordonnance.controller';
import { Consultation } from '../consultation/consultation.entity';
import { StaffModule } from '../staff/staff.module'; // Fournit StaffGuard et JwtService
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ordonnance, Consultation]),
    StaffModule, // Injection de StaffGuard (avec JwtService)
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
  ],
  controllers: [OrdonnanceController],
 providers: [OrdonnanceService],
  exports: [OrdonnanceService], // Doit être présent
})
export class OrdonnanceModule {}
