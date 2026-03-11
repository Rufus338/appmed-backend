import { Module } from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { CustomThrottlerGuard } from './custom-throttler.guard';
import { RateLimitingService } from './rate-limiting.service';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        // Global rate limiting
        throttlers: [
          {
            ttl: 60000, // 1 minute
            limit: 100, // 100 requests per minute globally
          },
        ],
        // Utiliser le stockage en mémoire par défaut au lieu de Redis
        // pour éviter les problèmes de dépendances
        // Skip successful requests for READ operations
        skipSuccessfulRequests: false,
        // Skip failed requests for authentication errors
        skipFailedRequests: false,
      }),
    }),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
    RateLimitingService,
  ],
  exports: [RateLimitingService],
})
export class RateLimitingModule {}
