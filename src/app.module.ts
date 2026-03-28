// src/app.module.ts - Module principal refactorisé et optimisé

import {
  Module,
  MiddlewareConsumer,
  NestModule,
  forwardRef,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Reflector } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule as NestScheduleModule } from '@nestjs/schedule';
import Joi from 'joi';

/**
 * ========================================
 * IMPORTS DES MODULES MÉTIER
 * ========================================
 */

// Core modules (Authentification et utilisateurs)
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { StaffModule } from './staff/staff.module';
import { EmailModule } from './email/email.module';
import { NotificationModule } from './notification/notification.module';

// Modules métier principaux
import { PatientModule } from './patient/patient.module';
import { ConsultationModule } from './consultation/consultation.module';
import { DossierMedicalModule } from './dossier-medical/dossier-medical.module';
import { OrdonnanceModule } from './ordonnance/ordonnance.module';
import { ExamensModule } from './examens/examens.module';
import { ActeChirurgicalModule } from './acte-chirurgical/acte-chirurgical.module';
import { HospitalizationModule } from './hospitalization/hospitalization.module';
import { NurseModule } from './nurse/nurse.module';
import { WaitingQueueModule } from './waiting-queue/waiting-queue.module';
import { DepartmentModule } from './department/department.module';
import { ScheduleModule } from './schedule/schedule.module';
import { AppointmentModule } from './appointment/appointment.module';
import { PharmacieModule } from './pharmacie/pharmacie.module';
import { FacturationModule } from './facturation/facturation.module';

// Modules support et utilitaires
import { IAModule } from './ia/ia.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CountryModule } from './country/country.module';
import { MessageInterStructureModule } from './message-interstructure/message-interstructure.module';
import { ProtectedModule } from './protected/protected.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { HealthModule } from './health/health.module';
import { AuditModule } from './audit/audit.module';
import { DeveloperModule } from './modules/developer/developer.module';
import { OwnerControlModule } from './modules/owner-control/owner-control.module';
import { AuditInterceptor } from './audit/audit.interceptor';
import { QualityModule } from './quality/quality.module';
import { PaginationModule } from './common/pagination/pagination.module';
import { ExceptionsModule } from './common/exceptions/exceptions.module';
import { ObservabilityModule } from './observability/observability.module';
import { RelationDepthInterceptor } from './common/interceptors/relation-depth.interceptor'; // ✅ MOYENNE #12: Limite profondeur relations

// Modules d'infrastructure
import { QueueModule } from './queue/queue.module';
import { SecurityModule } from './security/security.module';
import { MetricsModule } from './metrics/metrics.module';
import { VersioningModule } from './common/versioning/versioning.module';

// Nouveaux modules d'architecture hexagonale
import { AdvancedMetricsModule } from './observability/metrics/advanced-metrics.module';
import { StructuredLoggerModule } from './common/logger/structured-logger.module';
import { RedisCacheModule } from './cache/redis-cache.module';

// Modules communs et services
import { AppLogger } from './common/logger/logger.service';
import { PermissionsModule } from './common/permissions/permissions.module';
import { CacheService } from './common/services/cache.service';
import { LoggerModule } from './common/logger/logger.module';

// Middleware
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { RequestLoggingMiddleware } from './common/middleware/request-logging.middleware';
import { SecurityHeadersMiddleware } from './common/middleware/security-headers.middleware';
import { TenantMiddleware } from './common/middleware/tenant.middleware'; // ✅ CRITIQUE #14
import { CsrfMiddleware } from './common/middleware/csrf.middleware'; // ✅ ÉLEVÉE #7: Protection CSRF

// Configuration files
import {
  databaseConfig,
  redisConfig,
  sentryConfig,
  securityConfig,
} from './config';

// Vérifier lisibilité des fichiers .env avant la définition du décorateur @Module
const _envLocalPath = path.resolve(process.cwd(), '.env.local');
const _envPath = path.resolve(process.cwd(), '.env');
let _ignoreEnvFile = false;
try {
  // essayer de lire le fichier pour détecter EPERM sur Windows (ACL)
  try {
    fs.readFileSync(_envLocalPath, { encoding: 'utf8' });
  } catch (e) {
    try {
      fs.readFileSync(_envPath, { encoding: 'utf8' });
    } catch (e2) {
      _ignoreEnvFile = true;
    }
  }
} catch (e) {
  // en cas d'erreur inattendue, ignorer le fichier d'env pour éviter plantage
  _ignoreEnvFile = true;
}

// DEBUG INFO: afficher l'état du fichier .env et des variables process.env clés
try {
  const envExists = fs.existsSync(_envPath);
  let envReadable = false;
  try {
    fs.accessSync(_envPath, fs.constants.R_OK);
    envReadable = true;
  } catch (_accessErr) {
    envReadable = false;
  }

  // Ne PAS logger les secrets eux-mêmes — uniquement présence/absence
  // eslint-disable-next-line no-console
  console.log(
    `[startup] .env exists=${envExists} readable=${envReadable} ignoreEnvFile=${_ignoreEnvFile}`,
  );
  // eslint-disable-next-line no-console
  console.log(
    `[startup] process.env.SMTP_HOST=${process.env.SMTP_HOST ? process.env.SMTP_HOST : '<not set>'}, SMTP_PORT=${process.env.SMTP_PORT ? process.env.SMTP_PORT : '<not set>'}, OPENAI_API_KEY=${process.env.OPENAI_API_KEY ? 'present' : 'missing'}`,
  );
} catch (logErr) {
  // ignore logging errors
}

/**
 * Module principal de l'application MediQora
 *
 * Ce module centralise tous les modules de l'application avec :
 * - Configuration adaptative selon l'environnement
 * - Gestion des erreurs robuste
 * - Performance optimisée
 * - Sécurité renforcée
 * - Monitoring intégré
 */
@Module({
  imports: [
    // ========================================
    // 1. CONFIGURATION GLOBALE
    // ========================================
    // Ne fournir envFilePath que si les fichiers sont lisibles
    ConfigModule.forRoot({
      ignoreEnvFile: _ignoreEnvFile,
      isGlobal: true,
      load: [databaseConfig, redisConfig, sentryConfig, securityConfig],
      envFilePath: _ignoreEnvFile ? [] : ['.env.local', '.env'],
      validationSchema: Joi.object({
        // Environnement
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),

        // Base de données - en prod les champs sensibles sont requis, en dev on accepte des valeurs par défaut
        DATABASE_HOST: Joi.string().default('localhost'),
        DATABASE_PORT: Joi.number().default(5432),
        DATABASE_USERNAME: Joi.string().default('postgres'),
        DATABASE_PASSWORD: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required().min(6),
          otherwise: Joi.string().allow('').default(''),
        }),
        DATABASE_NAME: Joi.string().default('mediqora_db'),

        // JWT et sécurité - requis en production, en développement on fournit une valeur par défaut de test
        JWT_SECRET: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required().min(32),
          otherwise: Joi.string().default(
            'dev-jwt-secret-please-change-0000000000',
          ),
        }),
        JWT_REFRESH_SECRET: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required().min(32),
          otherwise: Joi.string().default(
            'dev-jwt-refresh-secret-please-change-0000',
          ),
        }),
        JWT_EXPIRATION: Joi.string().default('3600s'),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
        BCRYPT_SALT_ROUNDS: Joi.number().default(12),

        // Email - en production requis; en dev on accepte localhost ou valeurs de test
        SMTP_HOST: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required(),
          otherwise: Joi.string().default('localhost'),
        }),
        SMTP_PORT: Joi.number().default(587),
        SMTP_USER: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required(),
          otherwise: Joi.string().default('dev-smtp-user'),
        }),
        SMTP_PASS: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().required(),
          otherwise: Joi.string().default('dev-smtp-pass'),
        }),
        APP_URL: Joi.alternatives().conditional('NODE_ENV', {
          is: 'production',
          then: Joi.string().uri().required(),
          otherwise: Joi.string().uri().default('http://localhost:3000'),
        }),

        // Rate limiting
        THROTTLE_TTL: Joi.number().default(900),
        THROTTLE_LIMIT: Joi.number().default(100),

        // Redis (optionnel - désactivé par défaut)
        REDIS_ENABLED: Joi.string().default('false'),
        REDIS_HOST: Joi.string().default('localhost'),
        REDIS_PORT: Joi.number().default(6379),
        REDIS_PASSWORD: Joi.string().optional(),
        CACHE_TTL: Joi.number().default(600),
        CACHE_MAX: Joi.number().default(1000),

        // Sentry (optionnel)
        SENTRY_DSN: Joi.string().optional(),
      }),
    }),

    // ========================================
    // 2. CACHE ADAPTATIF
    // ========================================
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get('NODE_ENV');
        const redisHost = configService.get('REDIS_HOST');

        const baseConfig = {
          ttl: configService.get('CACHE_TTL', 600),
          max: configService.get('CACHE_MAX', 1000),
        };

        // Redis en production, mémoire en développement
        if (nodeEnv === 'production' && redisHost) {
          try {
            const redisStore = require('cache-manager-redis-store');
            return {
              ...baseConfig,
              store: redisStore,
              host: redisHost,
              port: configService.get('REDIS_PORT'),
              password: configService.get('REDIS_PASSWORD'),
            };
          } catch (error) {
            console.warn(
              '⚠️ Redis non disponible, utilisation du cache mémoire',
            );
            return baseConfig;
          }
        }

        return baseConfig;
      },
      inject: [ConfigService],
    }),

    // ========================================
    // 3. SYSTÈME DE PERMISSIONS
    // ========================================
    PermissionsModule,

    // ========================================
    // 4. RATE LIMITING ADAPTATIF
    // ========================================
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get('NODE_ENV');
        const isDev = nodeEnv === 'development';

        return {
          throttlers: [
            {
              name: 'default',
              ttl: configService.get<number>('THROTTLE_TTL', 60) * 1000,
              limit: isDev
                ? 1000
                : configService.get<number>('THROTTLE_LIMIT', 100), // ✅ ÉLEVÉE #8: Limite globale
            },
            {
              name: 'strict',
              ttl: 900000, // ✅ ÉLEVÉE #8: 15 minutes pour anti-bruteforce
              limit: isDev ? 100 : 3, // ✅ ÉLEVÉE #8: 3 tentatives max en prod, 100 en dev
            },
          ],
          skipIf: () => false,
        };
      },
    }),

    // ========================================
    // 5. BASE DE DONNÉES TYPEORM
    // ========================================
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get('NODE_ENV');

        // Récupération directe des variables d'environnement
        const dbHost = configService.get('DATABASE_HOST', 'localhost');
        const dbPort = configService.get('DATABASE_PORT', 5432);
        const dbUsername = configService.get('DATABASE_USERNAME', 'postgres');
        const dbPassword = configService.get('DATABASE_PASSWORD', '');
        const dbName = configService.get('DATABASE_NAME', 'mediqora_db');

        const config = {
          type: 'postgres' as const,
          host: dbHost,
          port: dbPort,
          username: dbUsername,
          password: dbPassword, // Utiliser le vrai mot de passe (pas de log)
          database: dbName,
          ssl: dbHost.includes('neon.tech'), // Activation automatique du SSL pour Neon Cloud
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          synchronize: false,
          migrationsRun: false,
          migrations: [__dirname + '/migrations/*.{ts,js}'],
          logging: false, // Désactivé pour la sécurité - ne pas exposer les requêtes SQL
          autoLoadEntities: true,
          // ✅ FIX CRITIQUE: Options pour éviter le blocage au démarrage
          extra: {
            max: 10,
            connectionTimeoutMillis: 5000, // Timeout de connexion (5 secondes)
            idleTimeoutMillis: 30000,
            // Ne pas bloquer si la connexion échoue
            retryAttempts: 1,
            retryDelay: 1000,
          },
          // ✅ FIX: Ne pas attendre la connexion au démarrage - connexion lazy
          // La connexion sera établie à la première requête
        };

        return config;
      },
    }),

    // ========================================
    // 6. VERSIONING API
    // ========================================
    VersioningModule.forRoot({
      defaultVersion: 'v1',
      supportedVersions: ['v1', 'v2'],
      deprecatedVersions: [],
      headerName: 'X-API-Version',
      queryParamName: 'version',
    }),

    // ========================================
    // 7. MODULES SYSTÈME
    // ========================================
    NestScheduleModule.forRoot(),

    // ========================================
    // 8. MODULES D'INFRASTRUCTURE
    // ========================================
    LoggerModule,
    HealthModule,
    MaintenanceModule,
    AuditModule,
    ObservabilityModule,

    // Modules d'infrastructure conditionnels (production seulement)
    QueueModule,
    SecurityModule,
    MetricsModule,
    RedisCacheModule,

    // ========================================
    // 12. MODULES D'ARCHITECTURE HEXAGONALE
    // ========================================
    AdvancedMetricsModule,
    StructuredLoggerModule,

    // ========================================
    // 9. MODULES MÉTIER - CORE
    // ========================================
    AuthModule,
    UserModule,
    StaffModule,
    EmailModule,
    NotificationModule,

    // ========================================
    // 10. MODULES MÉTIER - BUSINESS
    // ========================================
    PatientModule,
    ConsultationModule,
    DossierMedicalModule,
    OrdonnanceModule,
    ExamensModule,
    PharmacieModule,
    FacturationModule,
    ActeChirurgicalModule,
    HospitalizationModule,
    NurseModule,
    WaitingQueueModule,
    DepartmentModule,
    ScheduleModule,
    AppointmentModule, // ✅ Module appointments (rendez-vous)

    // ========================================
    // 11. MODULES SUPPORT
    // ========================================
    IAModule,
    DashboardModule,
    CountryModule,
    MessageInterStructureModule,
    ProtectedModule,
    QualityModule,
    DeveloperModule,
    OwnerControlModule,

    // ========================================
    // 12. MODULES COMMUNS (Performance & Architecture)
    // ========================================
    PaginationModule, // ✅ 4.4: Pagination cursor-based
    ExceptionsModule, // ✅ 5.2: Exceptions structurées
  ],
  providers: [
    // Garde globale pour limiter les requêtes
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    // Intercepteur d'audit global pour logger toutes les actions
    // Utilisation directe de useClass car AuditModule exporte AuditInterceptor
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    // ✅ MOYENNE #12: Interceptor pour limiter la profondeur des relations TypeORM
    {
      provide: APP_INTERCEPTOR,
      useClass: RelationDepthInterceptor,
    },
    // Services globaux
    AppLogger,
    CacheService,
  ],
  exports: [AppLogger, CacheService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        CorrelationIdMiddleware,
        TenantMiddleware, // ✅ CRITIQUE #14: Isolation tenant automatique
        CsrfMiddleware, // ✅ ÉLEVÉE #7: Protection CSRF (après sessions)
        SecurityHeadersMiddleware,
        RequestLoggingMiddleware,
      )
      .forRoutes('*');
  }
}
