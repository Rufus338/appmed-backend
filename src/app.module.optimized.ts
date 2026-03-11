import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';
import { SentryModule } from '@ntegral/nestjs-sentry';
import redisStore from 'cache-manager-redis-store';

// Core auth system (unified - imported first to resolve dependencies)
import { AuthCoreModule } from './auth/auth-core.module';
import { AuthModule } from './auth/auth.module';

// Unified permissions system
import { PermissionsUnifiedModule } from './common/permissions/permissions.unified.module';
// Import du nouveau système de rôles unifié
import './common/enums/roles.unified'; // Assure le chargement des définitions

// Core business modules (refactored)
import { UserModule } from './user/user.module';
import { StaffModule } from './staff/staff.module';
import { PatientModule } from './patient/patient.module';
import { ConsultationModule } from './consultation/consultation.module';
import { ExamensModule } from './examens/examens.module';
import { OrdonnanceModule } from './ordonnance/ordonnance.module';
import { DossierMedicalModule } from './dossier-medical/dossier-medical.module';
import { EmailModule } from './email/email.module';

// Infrastructure modules
import { HealthModule } from './health/health.module';
import { QueueModule } from './queue/queue.module';
import { MetricsModule } from './metrics/metrics.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { VersioningModule } from './common/versioning/versioning.module';

// Services globaux
import { CacheService } from './common/services/cache.service';
import { LoggerModule } from './common/logger/logger.module';

// Middleware
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { RequestLoggingMiddleware } from './common/middleware/request-logging.middleware';
import { SecurityHeadersMiddleware } from './common/middleware/security-headers.middleware';

// Configuration
import {
  databaseConfig,
  redisConfig,
  sentryConfig,
  securityConfig,
} from './config';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig, redisConfig, sentryConfig, securityConfig],
      envFilePath: ['.env.local', '.env'],
    }),

    // Base de données
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('database.host'),
        port: configService.get('database.port'),
        username: configService.get('database.username'),
        password: configService.get('database.password'),
        database: configService.get('database.name'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: false, // Utiliser les migrations en production
        logging: configService.get('NODE_ENV') === 'development',
        poolSize: configService.get('database.poolSize', 10),
        extra: {
          max: configService.get('database.poolSize', 10),
          connectionTimeoutMillis: 10000,
          idleTimeoutMillis: 30000,
        },
      }),
      inject: [ConfigService],
    }),

    // Cache Redis
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        store: redisStore as any,
        host: configService.get('REDIS_HOST'),
        port: configService.get('REDIS_PORT'),
        password: configService.get('REDIS_PASSWORD'),
        ttl: configService.get('CACHE_TTL'),
        max: configService.get('CACHE_MAX'),
      }),
      inject: [ConfigService],
    }),

    // Rate limiting
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: configService.get('security.rateLimitTtl', 60) * 1000, // TTL en millisecondes
            limit: configService.get('security.rateLimitMax', 100),
          },
        ],
        // Pour l'instant, on utilise le storage en mémoire par défaut
        // Pour Redis, il faudrait installer @nestjs/throttler-storage-redis
      }),
      inject: [ConfigService],
    }),

    // Monitoring avec Sentry
    SentryModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        dsn: configService.get('sentry.dsn'),
        environment: configService.get('NODE_ENV'),
        tracesSampleRate: configService.get('sentry.tracesSampleRate', 0.1),
        // Simplification de la configuration Sentry - les intégrations par défaut suffisent
        debug: configService.get('NODE_ENV') === 'development',
      }),
      inject: [ConfigService],
    }),

    // Versioning API
    VersioningModule.forRoot({
      defaultVersion: 'v1',
      supportedVersions: ['v1', 'v2'],
      deprecatedVersions: [],
      headerName: 'X-API-Version',
      queryParamName: 'version',
    }),

    // Modules système
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('redis.host'),
          port: configService.get('redis.port'),
          password: configService.get('redis.password'),
        },
      }),
      inject: [ConfigService],
    }),

    // Core authentication (loaded first to resolve dependencies)
    AuthCoreModule,
    
    // Unified permissions system
    PermissionsUnifiedModule,

    // Infrastructure modules
    LoggerModule,
    HealthModule,
    QueueModule,
    MetricsModule,
    MaintenanceModule,

    // Business modules (refactored and unified)
    AuthModule,
    UserModule,
    StaffModule,
    PatientModule,
    ConsultationModule,
    ExamensModule,
    OrdonnanceModule,
    DossierMedicalModule,
    EmailModule,
  ],
  providers: [
    CacheService,
    // Providers globaux
  ],
})
export class AppModuleOptimized implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        CorrelationIdMiddleware,
        SecurityHeadersMiddleware,
        RequestLoggingMiddleware,
      )
      .forRoutes('*');
  }
}
