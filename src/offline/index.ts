// 📁 src/offline/index.ts
// Barrel export pour le module offline

// Module
export * from './offline.module';

// Enums
export * from './enums/trust-level.enum';

// Interfaces
export * from './interfaces/jwt-payload-offline.interface';

// Entities
export * from './entities/medical-audit-log.entity';
export * from './entities/kill-switch.entity';
export * from './entities/staff-cache.sqlite';

// Config
export * from './config/sqlite-data-source';

// Services
export * from './services/connection-manager.service';
export * from './services/device-fingerprint.service';
export * from './services/crypto-chain.service';
export * from './services/database-routing.service';
export * from './services/medical-audit.service';
export * from './services/kill-switch.service';
export * from './services/sync.service';
export * from './services/offline-metrics.service';
export * from './services/emergency-mode.service';
export * from './services/auth-offline.service';

// Guards
export * from './guards/staff.guard.offline';
export * from './guards/subscription.guard.offline';

// Repositories
export * from './repositories/base.repository.interface';
export * from './repositories/abstract-routed.repository';
export * from './repositories/patient.repository.router';
export * from './repositories/consultation.repository.router';

// Entities SQLite - Phase 1
export * from './entities/patient.sqlite';
export * from './entities/consultation.sqlite';

// Entities SQLite - Phase 2
export * from './entities/nurse.sqlite';
export * from './entities/examen-ordonnance.sqlite';
export * from './entities/hospitalization.sqlite';

// Entities SQLite - Phase 3
export * from './entities/schedule.sqlite';
export * from './entities/acte-chirurgical.sqlite';
export * from './entities/reference.sqlite';

// Services - Phase 4
export * from './services/offline-security.service';
export * from './services/conflict-resolution.service';

