import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StructuredLoggerService } from './structured-logger.service';

@Module({
  imports: [ConfigModule],
  providers: [StructuredLoggerService],
  exports: [StructuredLoggerService],
})
export class StructuredLoggerModule {} 