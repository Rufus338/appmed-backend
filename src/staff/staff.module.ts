// src/staff/staff.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { Staff } from './staff.entity';
import { StaffService } from './staff.service';
// import { StaffController } from './staff.controller'; // Si vous avez un StaffController
import { StaffGuard } from './staff.guard';
import { UserModule } from '../user/user.module';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Staff]),
    JwtModule.register({}), // Assurez-vous que JwtModule est configuré (peut-être globalement dans AppModule)
    forwardRef(() => UserModule), 
    SecurityModule,
  ],
  // controllers: [StaffController], 
  providers: [
    StaffService,
    StaffGuard,
  ],
  exports: [
    StaffService,
    StaffGuard,
    TypeOrmModule,
  ],
})
export class StaffModule {}
