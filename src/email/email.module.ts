// src/email/email.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';
import { EmailToken } from './email-token.entity';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    ConfigModule,  
    TypeOrmModule.forFeature([EmailToken]),  
    UserModule,    // pour UserService
  ],
  providers: [EmailService],
  controllers: [EmailController],
  exports: [EmailService],
})
export class EmailModule {}
