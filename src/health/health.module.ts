import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HttpModule } from '@nestjs/axios';
import { JwtModule } from '@nestjs/jwt';
import { HealthController } from './health.controller';
import { DatabaseHealthIndicator } from './indicators/database.health';
import { RedisHealthIndicator } from './indicators/redis.health';
import { DiskHealthIndicator } from './indicators/disk.health';
import { MemoryHealthIndicator } from './indicators/memory.health';
import { EmailHealthIndicator } from './indicators/email.health';
import { SecurityHealthIndicator } from './indicators/security.health';
import { HealthService } from './health.service';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    TerminusModule,
    HttpModule,
    ConfigModule,
    JwtModule.register({
      secret:
        process.env.JWT_SECRET ??
        (() => {
          throw new Error('JWT_SECRET is required');
        })(),
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [HealthController],
  providers: [
    HealthService,
    DatabaseHealthIndicator,
    RedisHealthIndicator,
    DiskHealthIndicator,
    MemoryHealthIndicator,
    EmailHealthIndicator,
    SecurityHealthIndicator,
  ],
  exports: [HealthService],
})
export class HealthModule {}
