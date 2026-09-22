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
import { PrintModule } from './print/print.module';
import { ClinicalContextModule } from './clinical-context/clinical-context.module';
import { CataloguePlainteModule } from './catalogue-plainte/catalogue-plainte.module';
import { DiagnosisModule } from './diagnosis/diagnosis.module';
import { ClinicalDiagnosisModule } from './clinical-diagnosis/clinical-diagnosis.module';
import { ClinicalComplaintModule } from './clinical-complaint/clinical-complaint.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ResearchModule } from './research/research.module';
import { SearchModule } from './search/search.module';
import { TreatmentProtocolModule } from './protocols/treatment-protocol.module';

// Modules support et utilitaires
import { IAModule } from './ia/ia.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CountryModule } from './country/country.module';
import { MessageInterStructureModule } from './message-interstructure/message-interstructure.module';
import { StaffMessagingModule } from './staff-messaging/staff-messaging.module';
import { ProtectedModule } from './protected/protected.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { HealthModule } from './health/health.module';
import { AuditModule } from './audit/audit.module';
import { BreakGlassModule } from './break-glass/break-glass.module';
import { ItModule } from './it/it.module';
import { DeveloperModule } from './modules/developer/developer.module';
import { OwnerControlModule } from './modules/owner-control/owner-control.module';
import { DeploymentModule } from './deployment/deployment.module';
import { LicenseAuthorityModule } from './license-authority/license-authority.module';
import { AiGatewayModule } from './ai-gateway/ai-gateway.module';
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
import { RedisCacheService } from './cache/redis-cache.service';
import type { NormalizedRedisConfig } from './config/redis.config';
import { CloudflareR2Module } from './cloudflare-r2/cloudflare-r2.module';

// Modules communs et services
import { AppLogger } from './common/logger/logger.service';
import { PermissionsModule } from './common/permissions/permissions.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { LoggerModule } from './common/logger/logger.module';
import { CommonModule } from './common/common.module'; // ✅ Phase 8 — FeatureFlags + CircuitBreaker + SlowQuerySubscriber
import { KeepAliveModule } from './keep-alive/keep-alive.module'; // ✅ Empêche Neon scale-to-zero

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
    `[startup] SMTP_CONFIG=${process.env.SMTP_HOST ? 'present' : 'missing'}, OPENAI_API_KEY=${process.env.OPENAI_API_KEY ? 'present' : 'missing'}`,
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

        // Base de données : on autorise l'absence de certains champs si DATABASE_URL est fourni
        DATABASE_URL: Joi.string().uri().empty('').optional(),
        DATABASE_HOST: Joi.string().default('localhost'),
        DATABASE_PORT: Joi.number().default(5432),
        DATABASE_USERNAME: Joi.string().default('postgres'),
        DATABASE_PASSWORD: Joi.string().allow('').optional(),
        DATABASE_NAME: Joi.string().default('mediqora_db'),

        // JWT et sécurité - requis en production, en développement on fournit une valeur par défaut de test
        JWT_SECRET: Joi.when('NODE_ENV', {
          is: 'production',
          then: Joi.string().min(32).required(),
          otherwise: Joi.string()
            .min(16)
            .default('dev-only-jwt-secret-change-me-1234567890'),
        }),
        JWT_REFRESH_SECRET: Joi.when('NODE_ENV', {
          is: 'production',
          then: Joi.string().min(32).required(),
          otherwise: Joi.string()
            .min(16)
            .default('dev-only-jwt-refresh-secret-change-me-1234567890'),
        }),
        JWT_EXPIRATION: Joi.string().default('3600s'),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
        BCRYPT_SALT_ROUNDS: Joi.number().default(12),

        SMTP_HOST: Joi.string().empty('').optional().default('localhost'),
        SMTP_PORT: Joi.number().empty('').optional().default(587),
        SMTP_USER: Joi.string().empty('').optional().default('dev-smtp-user'),
        SMTP_PASS: Joi.string().empty('').optional().default('dev-smtp-pass'),
        APP_URL: Joi.string()
          .uri()
          .empty('')
          .optional()
          .default('http://localhost:3000'),

        // Rate limiting
        THROTTLE_TTL: Joi.number().empty('').default(900),
        THROTTLE_LIMIT: Joi.number().empty('').default(100),

        // Redis (optionnel - désactivé par défaut)
        // NE PAS mettre de default 'localhost' pour REDIS_HOST — sinon NestJS
        // tentera toujours de se connecter à Redis même si la variable est absente.
        REDIS_ENABLED: Joi.string().empty('').default('false'),
        REDIS_HOST: Joi.string().empty('').optional(),
        REDIS_PORT: Joi.number().empty('').default(6379),
        REDIS_PASSWORD: Joi.string().empty('').optional(),
        CACHE_TTL: Joi.number().empty('').default(600),
        CACHE_MAX: Joi.number().empty('').default(1000),

        // Sentry (optionnel)
        SENTRY_DSN: Joi.string().empty('').optional(),
      }),
    }),

    // ========================================
    // 2. CACHE ADAPTATIF
    // ========================================
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule, RedisCacheModule],
      useFactory: async (
        configService: ConfigService,
        redisCacheService: RedisCacheService,
      ) => {
        const redisConfig =
          configService.get<NormalizedRedisConfig>('redis');

        const baseConfig = {
          ttl: configService.get('CACHE_TTL', 600),
          max: configService.get('CACHE_MAX', 1000),
        };

        // ✅ Source de vérité unique : si Redis est activé, on branche le
        // cache-manager global sur le MÊME client ioredis que RedisCacheService
        // et Bull. Sinon, repli mémoire local (mono-instance).
        const client = redisCacheService?.getClient?.() ?? null;
        if (redisConfig?.enabled && client) {
          try {
            // Sonde courte : Redis joignable ? Sinon on conserve le cache
            // mémoire local plutôt que de perdre tout cache (fail-open Keyv).
            await Promise.race([
              client.ping(),
              new Promise((_, reject) =>
                setTimeout(
                  () => reject(new Error('redis probe timeout')),
                  2000,
                ),
              ),
            ]);
            const { RedisKeyvStore } = await import(
              './cache/redis-keyv.store'
            );
            const store = new RedisKeyvStore(client, redisConfig.keyPrefix);
            console.log(
              `[redis] Cache partagé activé (${redisConfig.host}:${redisConfig.port})`,
            );
            return {
              ...baseConfig,
              // NestJS (>= @nestjs/cache-manager v3) encapsule ce store dans Keyv.
              stores: [store],
            } as any;
          } catch (error) {
            console.warn(
              `⚠️ Redis injoignable (${(error as Error).message}) — cache mémoire local conservé`,
            );
            return baseConfig;
          }
        }

        return baseConfig;
      },
      inject: [ConfigService, RedisCacheService],
    }),

    // ========================================
    // 3. SYSTÈME DE PERMISSIONS
    // ========================================
    PermissionsModule,

    // ========================================
    // 3b. EVENT EMITTER — Global (facturation automatique)
    // ========================================
    EventEmitterModule.forRoot({
      wildcard: false,
      delimiter: '.',
      maxListeners: 50,
      verboseMemoryLeak: process.env.NODE_ENV === 'development',
    }),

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
                ? 10000
                : configService.get<number>('THROTTLE_LIMIT', 300), // ✅ AUGMENTÉ: 300 Requêtes / min en prod
            },
            {
              name: 'strict',
              ttl: 900000, // ✅ 15 minutes
              limit: isDev ? 1000 : 50, // ✅ AUGMENTÉ: 50 tentatives max en prod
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
        const dbConfig = configService.get('database');
        // Cloud Run / production : timeout pour les cold starts et handshakes SSL.
        const isCloudRun = !!(process.env.K_SERVICE || process.env.K_REVISION);
        const isProduction = configService.get('NODE_ENV') === 'production' || isCloudRun;
        // ⚠️ Le cold start Neon peut prendre 30-45s. On garde 30s par tentative
        // (au lieu de 60s) : en cas de saturation du pool, la requête échoue plus
        // vite au lieu de pendre 60s, et TypeORM réessaie (retryAttempts ci-dessous).
        const connectionTimeoutMs = isProduction
          ? Math.max(dbConfig?.connectionTimeoutMs || 30000, 30000)
          : (dbConfig?.connectionTimeoutMs || 5000);
        // En prod, on augmente les tentatives : le cold start Neon peut prendre
        // 30-45s, il faut laisser TypeORM réessayer suffisamment longtemps.
        const retryAttempts = isProduction
          ? Math.max(dbConfig?.retryAttempts || 5, 10)
          : (dbConfig?.retryAttempts || 3);
        const retryDelayMs = isProduction
          ? Math.max(dbConfig?.retryDelayMs || 5000, 5000)
          : (dbConfig?.retryDelayMs || 3000);

        const typeOrmOptions: any = {
          type: 'postgres',
          autoLoadEntities: true,
          synchronize: false,
          migrationsRun: false,
          migrations: [__dirname + '/migrations/*.{ts,js}'],
          // 🧪 Instrumentation benchmark (défaut INCHANGÉ = ['error']).
          // Activer le comptage SQL avec DB_LOGGING=query,error (voir scripts/benchmark).
          logging: (process.env.DB_LOGGING
            ? (process.env.DB_LOGGING.split(',')
                .map((s) => s.trim())
                .filter(Boolean) as any)
            : ['error']),
          maxQueryExecutionTime: process.env.DB_LOG_MAX_QUERY_MS
            ? Number(process.env.DB_LOG_MAX_QUERY_MS)
            : undefined,
          retryAttempts,
          retryDelay: retryDelayMs,
          extra: {
            // Pool de connexions. ⚠️ `max: 2` en production créait un plafond de
            // débit : deux requêtes lentes (statistiques, recherche) suffisaient à
            // saturer le pool et TOUTES les autres routes échouaient en
            // « timeout exceeded when trying to connect ».
            // Le pooler Neon multiplexe côté serveur : 10 connexions clientes
            // restent larges et évitent l'étranglement. Ajustable par DB_POOL_MAX.
            max: Number(
              configService.get(
                'DB_POOL_MAX',
                isProduction ? 10 : (dbConfig?.poolSize || 10),
              ),
            ),
            // Une connexion chaude par instance évite un cold connect par requête.
            min: Number(configService.get('DB_POOL_MIN', 1)),
            connectionTimeoutMillis: connectionTimeoutMs,
            // Neon tue les connexions idle après 5 min — on garde 4 min pour marge
            idleTimeoutMillis: isProduction ? 240000 : 30000,
            // ✅ Bornes serveur : aucun statement ni transaction ne doit immobiliser
            // une connexion du pool indéfiniment (requêtes analytiques/verrous).
            options: [
              `-c statement_timeout=${Number(
                configService.get('DB_STATEMENT_TIMEOUT_MS', 30000),
              )}`,
              `-c idle_in_transaction_session_timeout=${Number(
                configService.get('DB_IDLE_TX_TIMEOUT_MS', 30000),
              )}`,
            ].join(' '),
            // Identifiant pour Neon monitoring
            application_name: 'mediqora-api',
          },
        };

        if (dbConfig?.url) {
          // Strip params not supported by Neon's PgBouncer — unknown startup parameters
          // cause PgBouncer to immediately close the connection ("terminated unexpectedly").
          // - channel_binding: not supported by pg driver
          // - connect_timeout: libpq param, not understood by PgBouncer; use connectionTimeoutMillis instead
          // - sslmode: we configure SSL explicitly via typeOrmOptions.ssl below, avoid duplicate negotiation
          let cleanUrl = dbConfig.url
            .replace(/[&?]channel_binding=[^&]*/g, '')
            .replace(/[&?]connect_timeout=[^&]*/g, '')
            .replace(/[&?]sslmode=[^&]*/g, '')
            .replace(/\?&/, '?') // Fix ?& artifact
            .replace(/[?&]$/, ''); // Trim trailing ? or &
          typeOrmOptions.url = cleanUrl;
          // Log target host WITHOUT credentials for debugging
          try {
            const u = new URL(cleanUrl);
            console.error(`[DB-CONFIG] Using DATABASE_URL → host=${u.hostname}:${u.port}, db=${u.pathname.replace(/^\//, '')}, ssl=${dbConfig?.ssl ? 'yes' : 'no'}, timeout=${connectionTimeoutMs}ms, poolMax=${typeOrmOptions.extra.max}`);
          } catch {}
        } else {
          typeOrmOptions.host = dbConfig?.host || 'localhost';
          typeOrmOptions.port = dbConfig?.port || 5432;
          typeOrmOptions.username = dbConfig?.username || 'postgres';
          typeOrmOptions.password = dbConfig?.password || '';
          typeOrmOptions.database = dbConfig?.name || 'mediqora_db';
          console.error(`[DB-CONFIG] Using DATABASE_* vars → host=${typeOrmOptions.host}:${typeOrmOptions.port}, db=${typeOrmOptions.database}, ssl=${dbConfig?.ssl ? 'yes' : 'no'}, timeout=${connectionTimeoutMs}ms`);
        }

        // Configuration SSL robuste
        if (dbConfig?.ssl) {
          typeOrmOptions.ssl = {
            rejectUnauthorized: false, // Nécessaire pour Neon/Railway avec certificats autosignés
          };
        }

        return typeOrmOptions;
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

    // Keep-alive Neon (empêche scale-to-zero)
    KeepAliveModule,

    // ========================================
    // 8. MODULES D'INFRASTRUCTURE
    // ========================================
    LoggerModule,
    HealthModule,
    MaintenanceModule,
    AuditModule,
    BreakGlassModule, // Phase 4: Break-glass access workflow
    ItModule, // 🖥️ Espace informatique de la structure (hôpital)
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
    CloudflareR2Module,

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
    PrintModule,
    ActeChirurgicalModule,
    HospitalizationModule,
    ClinicalContextModule,
    CataloguePlainteModule, // ✅ Catalogue des plaintes / symptômes
    DiagnosisModule, // ✅ Référentiel diagnostique (CIM-10 hybride global + tenant)
    ClinicalDiagnosisModule, // ✅ Diagnostics cliniques normalisés (append-only, tenant)
    ClinicalComplaintModule, // ✅ Plaintes/symptômes/signes (tenant, sans versioning complet)
    AnalyticsModule, // ✅ Statistiques & épidémiologie scopées hôpital (vues analytics.*)
    ResearchModule, // ✅ Études de recherche par hôpital (pseudonymisées, auditées)
    SearchModule, // ✅ Recherche & Analyse multicritère (moteur médical)
    TreatmentProtocolModule, // ✅ Protocoles thérapeutiques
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
    StaffMessagingModule,
    ProtectedModule,
    QualityModule,
    DeveloperModule,
    OwnerControlModule,
    DeploymentModule,
    LicenseAuthorityModule,
    AiGatewayModule,

    // ========================================
    // 12. MODULES COMMUNS (Performance & Architecture)
    // ========================================
    PaginationModule, // ✅ 4.4: Pagination cursor-based
    ExceptionsModule, // ✅ 5.2: Exceptions structurées

    // ========================================
    // 13. MODULE INFRASTRUCTURE TRANSVERSALE (Phase 8)
    // ========================================
    // CommonModule est @Global() : expose FeatureFlagService + CircuitBreakerRegistry
    // à tous les modules sans avoir besoin de l'importer individuellement.
    // SlowQuerySubscriber est auto-enregistré au démarrage via DataSource.subscribers.push().
    CommonModule,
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
  ],
  exports: [AppLogger],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        CorrelationIdMiddleware,
        TenantMiddleware, // ✅ CRITIQUE #14: Isolation tenant automatique
        CsrfMiddleware, // ✅ ÉLEVÉE #7: Protection CSRF (après sessions)
        SecurityHeadersMiddleware,
        RequestLoggingMiddleware, // ✅ Monitoring des appels API
      )
      .forRoutes('*');
  }
}
