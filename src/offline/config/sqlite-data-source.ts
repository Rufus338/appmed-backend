// 📁 src/offline/config/sqlite-data-source.ts
// Configuration de la source de données SQLite pour le mode offline

import { DataSource, DataSourceOptions } from 'typeorm';
import * as path from 'path';
import * as fs from 'fs';

// Import des entités SQLite
import {
  StaffCache,
  SubscriptionCache,
  TokenBlacklist,
  OfflineOperation,
  OfflineSession,
  ProcessedSyncId,
} from '../entities/staff-cache.sqlite';
import { PatientOffline } from '../entities/patient.sqlite';
import { ConsultationOffline } from '../entities/consultation.sqlite';

// Phase 2: Module Nurse
import {
  NurseObservationOffline,
  NurseActionOffline,
  NurseMedicationAdministrationOffline,
} from '../entities/nurse.sqlite';

// Phase 2: Examen + Ordonnance
import { ExamenOffline, OrdonnanceOffline } from '../entities/examen-ordonnance.sqlite';

// Phase 2: Hospitalization
import {
  HospitalizationOffline,
  HospitalizationFollowUpOffline,
} from '../entities/hospitalization.sqlite';

// Phase 3: Schedule (Cache)
import {
  DailyScheduleCache,
  ScheduleAssignmentCache,
  SurgicalBlockCache,
} from '../entities/schedule.sqlite';

// Phase 3: Autres entités
import {
  ActeChirurgicalOffline,
  WaitingQueueCache,
  AppointmentCache,
} from '../entities/acte-chirurgical.sqlite';

// Phase 3: Entités de référence (Cache)
import {
  StaffReferenceCache,
  DepartmentReferenceCache,
  DossierMedicalCache,
} from '../entities/reference.sqlite';

/**
 * 📦 Configuration SQLite pour le mode offline
 * 
 * Cette base de données est utilisée UNIQUEMENT sur :
 * - 📱 APK Android/iOS
 * - 🖥️ Desktop (Electron)
 * 
 * Elle stocke :
 * - Cache du staff (authentification offline)
 * - Cache des abonnements
 * - Opérations en attente de synchronisation
 * - Blacklist des tokens révoqués
 */

// Déterminer le chemin de la base SQLite selon la plateforme
function getSqlitePath(): string {
  const isProduction = process.env.NODE_ENV === 'production';
  const isElectron = process.env.ELECTRON_RUN_AS_NODE === '1' || process.versions['electron'];
  
  // En développement : dans le dossier data/ du projet
  if (!isProduction) {
    const devPath = path.join(process.cwd(), 'data');
    if (!fs.existsSync(devPath)) {
      fs.mkdirSync(devPath, { recursive: true });
    }
    return path.join(devPath, 'appmed-offline.db');
  }
  
  // En production Electron : dans le dossier userData
  if (isElectron) {
    // Electron fournit app.getPath('userData') pour les données persistantes
    const userDataPath = process.env.APP_USER_DATA_PATH || 
      path.join(process.env.APPDATA || process.env.HOME || '', 'AppMed');
    
    if (!fs.existsSync(userDataPath)) {
      fs.mkdirSync(userDataPath, { recursive: true });
    }
    return path.join(userDataPath, 'offline.db');
  }
  
  // Mobile (React Native / Capacitor) : chemin géré par le plugin natif
  // Pour l'instant, fallback sur un chemin standard
  const mobilePath = process.env.MOBILE_DB_PATH || path.join(process.cwd(), 'data');
  if (!fs.existsSync(mobilePath)) {
    fs.mkdirSync(mobilePath, { recursive: true });
  }
  return path.join(mobilePath, 'appmed-offline.db');
}

/**
 * Options de configuration SQLite
 */
export const sqliteDataSourceOptions: DataSourceOptions = {
  type: 'better-sqlite3',
  database: getSqlitePath(),
  
  // Entités SQLite uniquement (pas les entités PostgreSQL)
  entities: [
    // Base (Phase 0-1)
    StaffCache,
    SubscriptionCache,
    TokenBlacklist,
    OfflineOperation,
    OfflineSession,
    ProcessedSyncId,
    PatientOffline,
    ConsultationOffline,
    
    // Phase 2: Module Nurse
    NurseObservationOffline,
    NurseActionOffline,
    NurseMedicationAdministrationOffline,
    
    // Phase 2: Examen + Ordonnance
    ExamenOffline,
    OrdonnanceOffline,
    
    // Phase 2: Hospitalization
    HospitalizationOffline,
    HospitalizationFollowUpOffline,
    
    // Phase 3: Schedule (Cache - Lecture seule)
    DailyScheduleCache,
    ScheduleAssignmentCache,
    SurgicalBlockCache,
    
    // Phase 3: Autres entités
    ActeChirurgicalOffline,
    WaitingQueueCache,
    AppointmentCache,
    
    // Phase 3: Entités de référence (Cache)
    StaffReferenceCache,
    DepartmentReferenceCache,
    DossierMedicalCache,
  ],
  
  // Synchronisation automatique (créer les tables si elles n'existent pas)
  synchronize: true,
  
  // Options SQLite spécifiques
  // enableWAL: true, // Write-Ahead Logging pour de meilleures performances
  
  // Logging en développement uniquement
  logging: process.env.NODE_ENV !== 'production',
  
  // Options supplémentaires
  // Note: SQLCipher pour le chiffrement sera ajouté plus tard
};

/**
 * DataSource SQLite pour le mode offline
 */
export const SqliteDataSource = new DataSource(sqliteDataSourceOptions);

/**
 * Initialise la connexion SQLite
 */
export async function initializeSqliteConnection(): Promise<DataSource> {
  if (!SqliteDataSource.isInitialized) {
    try {
      await SqliteDataSource.initialize();
      console.log('✅ SQLite local database initialized at:', getSqlitePath());
    } catch (error) {
      console.error('❌ Failed to initialize SQLite database:', error);
      throw error;
    }
  }
  return SqliteDataSource;
}

/**
 * Ferme la connexion SQLite proprement
 */
export async function closeSqliteConnection(): Promise<void> {
  if (SqliteDataSource.isInitialized) {
    await SqliteDataSource.destroy();
    console.log('🔒 SQLite database connection closed');
  }
}

/**
 * Vérifie si SQLite est disponible (environnement natif)
 */
export function isSqliteAvailable(): boolean {
  try {
    require('better-sqlite3');
    return true;
  } catch {
    return false;
  }
}

export default SqliteDataSource;

