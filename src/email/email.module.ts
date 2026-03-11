// src/email/email.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';
import { EmailToken } from './email-token.entity';
import { UserModule } from '../user/user.module';
import { NotificationModule } from '../notification/notification.module';
import { StaffModule } from '../staff/staff.module'; // ✅ NOUVEAU

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([EmailToken]),
    forwardRef(() => UserModule), // ✅ CORRIGÉ : forwardRef pour éviter dépendance circulaire
    forwardRef(() => NotificationModule), // pour NotificationService
    forwardRef(() => StaffModule), // ✅ NOUVEAU : Pour StaffService (emails staff)
  ],
  providers: [EmailService],
  controllers: [EmailController],
  exports: [EmailService],
})
export class EmailModule {}
