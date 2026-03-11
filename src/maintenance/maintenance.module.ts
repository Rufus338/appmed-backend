import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../user/user.entity';
import { TokenCleanerService } from './token-cleaner.service';
import { ConfigModule } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import { LoggerModule } from '../common/logger/logger.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([User]),
    ConfigModule,
    LoggerModule,
  ],
  providers: [TokenCleanerService, AppLogger],
})
export class MaintenanceModule {}
