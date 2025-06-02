// src/message-interstructure/message-interstructure.module.ts

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageInterStructure } from './message-interstructure.entity';
import { MessageInterStructureService } from './message-interstructure.service';
import { MessageInterStructureController } from './message-interstructure.controller';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Staff } from '../staff/staff.entity';
import { NotificationService } from '../notification/notification.service';
import { JwtModule } from '@nestjs/jwt';
import { StaffModule } from '../staff/staff.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MessageInterStructure, User, Patient, Staff]),
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_EXPIRATION || '3600s' },
    }),
    StaffModule,
  ],
  controllers: [MessageInterStructureController],
  providers: [MessageInterStructureService, NotificationService],
  exports: [MessageInterStructureService],
})
export class MessageInterStructureModule {}
