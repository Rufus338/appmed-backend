import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdvancedMetricsService } from './advanced-metrics.service';
import { RedisCacheService } from '../../cache/redis-cache.service';

@Module({
  imports: [ConfigModule],
  providers: [AdvancedMetricsService, RedisCacheService],
  exports: [AdvancedMetricsService],
})
export class AdvancedMetricsModule {} 