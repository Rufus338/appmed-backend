// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import Joi from 'joi';

/**
 * Modules métier de l'application AppMed
 * Chaque module représente un domaine fonctionnel distinct
 */

// Core modules
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { StaffModule } from './staff/staff.module';
import { EmailModule } from './email/email.module';

// Business modules
import { PatientModule } from './patient/patient.module';
import { ConsultationModule } from './consultation/consultation.module';
import { DossierMedicalModule } from './dossier-medical/dossier-medical.module';
import { OrdonnanceModule } from './ordonnance/ordonnance.module';
import { ExamensModule } from './examens/examens.module';
import { ActeChirurgicalModule } from './acte-chirurgical/acte-chirurgical.module';

// Support modules
import { IAModule } from './ia/ia.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CountryModule } from './country/country.module';
import { MessageInterStructureModule } from './message-interstructure/message-interstructure.module';
import { ProtectedModule } from './protected/protected.module';
import { MaintenanceModule } from './maintenance/maintenance.module';

// Common services
import { AppLogger } from './common/logger/logger.service';

/**
 * Module principal de l'application
 * Configure les aspects globaux :
 * - Variables d'environnement avec validation
 * - Protection contre les attaques par force brute (throttling)
 * - Connexion base de données
 * - Logging centralisé
 */
@Module({
  imports: [
    // AJOUT: Configuration du CacheModule (en mémoire pour commencer)
    CacheModule.register({
      isGlobal: true, // Rendre le CacheModule disponible globalement
      ttl: 600, // Temps de vie par défaut des entrées de cache en secondes (10 minutes)
      // Pour utiliser Redis (exemple, nécessite l'installation de cache-manager-redis-store et la configuration de Redis)
      // store: redisStore,
      // host: 'localhost',
      // port: 6379,
    }),
    // 1. ConfigModule global avec validation
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        DATABASE_HOST: Joi.string().required(),
        DATABASE_PORT: Joi.number().default(5432),
        DATABASE_USERNAME: Joi.string().required(),
        DATABASE_PASSWORD: Joi.string().required(),
        DATABASE_NAME: Joi.string().required(),

        JWT_SECRET: Joi.string().required(),
        JWT_REFRESH_SECRET: Joi.string().required(), // ✅ AJOUT OBLIGATOIRE
        JWT_EXPIRATION: Joi.string().default('3600s'),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'), // AJOUTÉ: Expiration du refresh token

        BCRYPT_SALT_ROUNDS: Joi.number().default(10),

        SMTP_HOST: Joi.string().required(),
        SMTP_PORT: Joi.number().default(587),
        SMTP_USER: Joi.string().required(),
        SMTP_PASS: Joi.string().required(),
        APP_URL: Joi.string().uri().required(),

        THROTTLE_TTL: Joi.number().default(900),
        THROTTLE_LIMIT: Joi.number().default(100),
      }),
    }),

    // 2. Throttler global
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cs: ConfigService) => ({
        throttlers: [
          {
            ttl: cs.get<number>('THROTTLE_TTL') ?? 60,
            limit: cs.get<number>('THROTTLE_LIMIT') ?? 10,
          },
        ],
      }),
    }),

    // 3. TypeORM asynchrone
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cs: ConfigService) => ({
        type: 'postgres',
        host: cs.get<string>('DATABASE_HOST'),
        port: cs.get<number>('DATABASE_PORT'),
        username: cs.get<string>('DATABASE_USERNAME'),
        password: cs.get<string>('DATABASE_PASSWORD'),
        database: cs.get<string>('DATABASE_NAME'),
        autoLoadEntities: true, // charge automatiquement les entités importées
        synchronize: false,
        migrationsRun: false,
        migrations: [__dirname + '/migrations/*.{ts,js}'],
        logging: cs.get<string>('NODE_ENV') !== 'production',
      }),
    }),

    // 4. Modules métier
    // Core modules
    UserModule,
    AuthModule,
    StaffModule,
    EmailModule,

    // Modules métier
    PatientModule,
    ConsultationModule,
    DossierMedicalModule,
    OrdonnanceModule,
    ExamensModule,
    ActeChirurgicalModule,

    // Modules support
    IAModule,
    DashboardModule,
    CountryModule,
    MessageInterStructureModule,
    ProtectedModule,
    MaintenanceModule,
  ],
  providers: [
    // Garde globale pour limiter les requêtes
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    AppLogger,
  ],
  exports: [AppLogger],
})
export class AppModule {}
