// 📁 src/offline/offline.module.ts
// Module principal pour la gestion du mode offline

import { Module, Global, DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

// Entities
import { MedicalAuditLog } from './entities/medical-audit-log.entity';
import { KillSwitch } from './entities/kill-switch.entity';
import { Subscription } from '../subscription/subscription.entity';
import {
  StaffCache,
  SubscriptionCache,
  TokenBlacklist,
  OfflineOperation,
  OfflineSession,
  ProcessedSyncId,
} from './entities/staff-cache.sqlite';

// Config SQLite
import { isSqliteAvailable } from './config/sqlite-data-source';

// Services
import { ConnectionManagerService } from './services/connection-manager.service';
import { DeviceFingerprintService } from './services/device-fingerprint.service';
import { CryptoChainService } from './services/crypto-chain.service';
import { MedicalAuditService } from './services/medical-audit.service';
import { KillSwitchService } from './services/kill-switch.service';
import { SyncService } from './services/sync.service';
import { OfflineMetricsService } from './services/offline-metrics.service';
import { EmergencyModeService } from './services/emergency-mode.service';
import { AuthOfflineService } from './services/auth-offline.service';
import { DatabaseRoutingService } from './services/database-routing.service';
import { OfflineSecurityService } from './services/offline-security.service';
import { ConflictResolutionService } from './services/conflict-resolution.service';

// Guards
import { StaffGuardOffline } from './guards/staff.guard.offline';
import { SubscriptionGuardOffline } from './guards/subscription.guard.offline';

// Repositories
import { PatientRepositoryRouter } from './repositories/patient.repository.router';
import { ConsultationRepositoryRouter } from './repositories/consultation.repository.router';

/**
 * 🔌 Module Offline
 * 
 * Fournit toute l'infrastructure pour le mode offline :
 * - Authentification adaptative (Trust Level)
 * - Synchronisation bidirectionnelle
 * - Chaînage cryptographique des opérations
 * - Journal médico-légal
 * - Kill-switch serveur
 * - Mode urgence médicale
 * - Métriques et observabilité
 */
@Global()
@Module({
  imports: [
    // Event Emitter pour la communication inter-services
    EventEmitterModule.forRoot({
      wildcard: false,
      delimiter: '.',
      newListener: false,
      removeListener: false,
      maxListeners: 20,
      verboseMemoryLeak: false,
      ignoreErrors: false,
    }),

    // Scheduler pour les tâches périodiques
    ScheduleModule.forRoot(),

    // JWT pour la validation des tokens
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET') || 'default-secret-for-dev',
        signOptions: {
          expiresIn: 900, // 15 minutes en secondes
        },
      }),
      inject: [ConfigService],
    }),

    // Entities pour la DB cloud (PostgreSQL)
    TypeOrmModule.forFeature([
      MedicalAuditLog,
      KillSwitch,
      Subscription, // Pour vérification d'abonnement dans SubscriptionGuardOffline
    ]),

    // TODO: Configurer une connexion SQLite séparée pour le cache local
    // TypeOrmModule.forFeature([
    //   StaffCache,
    //   SubscriptionCache,
    //   TokenBlacklist,
    //   OfflineOperation,
    //   OfflineSession,
    //   ProcessedSyncId,
    // ], 'local'),
  ],

  providers: [
    // Services de base
    ConnectionManagerService,
    DeviceFingerprintService,
    CryptoChainService,

    // Routage de base de données (SQLite / PostgreSQL)
    DatabaseRoutingService,

    // Audit et sécurité
    MedicalAuditService,
    KillSwitchService,

    // Synchronisation
    SyncService,

    // Métriques et observabilité
    OfflineMetricsService,

    // Mode urgence
    EmergencyModeService,

    // Authentification
    AuthOfflineService,

    // Guards
    StaffGuardOffline,
    SubscriptionGuardOffline,

    // Repositories
    PatientRepositoryRouter,
    ConsultationRepositoryRouter,

    // Phase 4: Sécurité avancée
    OfflineSecurityService,
    ConflictResolutionService,
  ],

  exports: [
    // Services exportés pour utilisation dans d'autres modules
    ConnectionManagerService,
    DeviceFingerprintService,
    CryptoChainService,
    DatabaseRoutingService,
    MedicalAuditService,
    KillSwitchService,
    SyncService,
    OfflineMetricsService,
    EmergencyModeService,
    AuthOfflineService,

    // Guards exportés
    StaffGuardOffline,
    SubscriptionGuardOffline,

    // Repositories exportés
    PatientRepositoryRouter,
    ConsultationRepositoryRouter,

    // Phase 4: Sécurité avancée exportée
    OfflineSecurityService,
    ConflictResolutionService,

    // Modules réexportés
    JwtModule,
  ],
})
export class OfflineModule {}

/**
 * Configuration pour la connexion SQLite locale
 * À ajouter dans app.module.ts ou un fichier de config séparé
 */
export const SQLITE_LOCAL_CONFIG = {
  name: 'local',
  type: 'better-sqlite3' as const,
  database: './data/appmed-offline.db',
  entities: [
    StaffCache,
    SubscriptionCache,
    TokenBlacklist,
    OfflineOperation,
    OfflineSession,
    ProcessedSyncId,
  ],
  synchronize: true, // Pour dev uniquement
  logging: false,
};

/**
 * Entities pour la DB cloud (PostgreSQL)
 */
export const CLOUD_ENTITIES = [
  MedicalAuditLog,
  KillSwitch,
];

/**
 * Entities pour la DB locale (SQLite)
 */
export const LOCAL_ENTITIES = [
  StaffCache,
  SubscriptionCache,
  TokenBlacklist,
  OfflineOperation,
  OfflineSession,
  ProcessedSyncId,
];

