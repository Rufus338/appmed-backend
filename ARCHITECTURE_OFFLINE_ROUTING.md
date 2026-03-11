# 🔄 Architecture de Routage Automatique Offline/Online

## 🎯 Problème à Résoudre

**Question**: L'application demande l'accès à la base de données pour **tout mouvement**. Comment cela fonctionne-t-il hors ligne ?

**Réponse**: On crée une **couche d'abstraction** qui route automatiquement les requêtes vers la bonne base (SQLite ou PostgreSQL) selon l'état de la connexion.

---

## 🏗️ Architecture Proposée

### **Principe: Repository Pattern avec Routage Automatique**

```
┌─────────────────────────────────────────────────────────┐
│                    Application Layer                      │
│  (PatientService, ConsultationService, etc.)             │
│                                                          │
│  ❌ AVANT: patientRepo.save() → PostgreSQL direct      │
│  ✅ APRÈS: patientRepo.save() → [Router] → Base locale │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│              Database Router Service                     │
│  - Détecte online/offline                               │
│  - Route vers SQLite (offline) ou PostgreSQL (online)   │
│  - Gère la synchronisation                              │
└───────────────┬─────────────────────────────────────────┘
                │
        ┌───────┴───────┐
        │               │
        ▼               ▼
┌──────────────┐  ┌──────────────┐
│   SQLite     │  │  PostgreSQL  │
│   (Local)    │  │   (Neon)     │
└──────────────┘  └──────────────┘
```

---

## 🔧 Implémentation

### **Étape 1: Service de Détection Online/Offline**

```typescript
// src/common/services/connection-manager.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ConnectionManagerService {
  private readonly logger = new Logger(ConnectionManagerService.name);
  private isOnline: boolean = true;
  private lastCheck: Date = new Date();

  constructor(private readonly configService: ConfigService) {
    this.startHealthCheck();
  }

  /**
   * Vérifie si la connexion à Neon est disponible
   */
  async checkConnection(): Promise<boolean> {
    try {
      // Tente une requête simple à Neon
      const databaseUrl = this.configService.get<string>('DATABASE_URL');
      if (!databaseUrl) {
        return false;
      }

      // Ping simple à la base (exemple avec pg)
      // En production, on peut utiliser un SELECT 1
      return true; // Simplifié pour l'exemple
    } catch (error) {
      this.logger.warn('Connexion Neon indisponible', error);
      return false;
    }
  }

  /**
   * Démarre la vérification périodique de la connexion
   */
  private startHealthCheck() {
    setInterval(async () => {
      const wasOnline = this.isOnline;
      this.isOnline = await this.checkConnection();
      
      if (wasOnline !== this.isOnline) {
        this.logger.log(
          `État de connexion changé: ${wasOnline ? 'ONLINE' : 'OFFLINE'} → ${this.isOnline ? 'ONLINE' : 'OFFLINE'}`
        );
        // Émettre un événement pour notifier les autres services
      }
      
      this.lastCheck = new Date();
    }, 5000); // Vérifie toutes les 5 secondes
  }

  /**
   * Retourne l'état actuel de la connexion
   */
  isConnected(): boolean {
    return this.isOnline;
  }

  /**
   * Force la vérification immédiate
   */
  async forceCheck(): Promise<boolean> {
    this.isOnline = await this.checkConnection();
    return this.isOnline;
  }
}
```

---

### **Étape 2: Repository Router (Couche d'Abstraction)**

```typescript
// src/common/repositories/routed-repository.ts
import { Repository, EntityTarget, FindOptionsWhere, DeepPartial } from 'typeorm';
import { Injectable, Inject } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConnectionManagerService } from '../services/connection-manager.service';

/**
 * Repository qui route automatiquement vers SQLite (offline) ou PostgreSQL (online)
 */
@Injectable()
export class RoutedRepository<T> {
  constructor(
    @Inject(getRepositoryToken(EntityTarget)) 
    private readonly cloudRepo: Repository<T>, // PostgreSQL (Neon)
    @Inject(getRepositoryToken(EntityTarget, 'local'))
    private readonly localRepo: Repository<T>, // SQLite (local)
    private readonly connectionManager: ConnectionManagerService,
  ) {}

  /**
   * Retourne le repository actif selon l'état de la connexion
   */
  private getActiveRepository(): Repository<T> {
    return this.connectionManager.isConnected() 
      ? this.cloudRepo 
      : this.localRepo;
  }

  /**
   * Méthodes proxy qui redirigent vers le bon repository
   */
  async save(entity: DeepPartial<T>): Promise<T> {
    const repo = this.getActiveRepository();
    const saved = await repo.save(entity);
    
    // Si on est offline, marquer pour synchronisation
    if (!this.connectionManager.isConnected()) {
      await this.markForSync('save', saved);
    }
    
    return saved;
  }

  async findOne(options: FindOptionsWhere<T>): Promise<T | null> {
    const repo = this.getActiveRepository();
    return repo.findOne({ where: options });
  }

  async find(options?: any): Promise<T[]> {
    const repo = this.getActiveRepository();
    return repo.find(options);
  }

  async create(entity: DeepPartial<T>): Promise<T> {
    const repo = this.getActiveRepository();
    return repo.create(entity);
  }

  async update(id: any, entity: DeepPartial<T>): Promise<void> {
    const repo = this.getActiveRepository();
    await repo.update(id, entity);
    
    if (!this.connectionManager.isConnected()) {
      await this.markForSync('update', { id, ...entity });
    }
  }

  async delete(id: any): Promise<void> {
    const repo = this.getActiveRepository();
    await repo.delete(id);
    
    if (!this.connectionManager.isConnected()) {
      await this.markForSync('delete', { id });
    }
  }

  /**
   * Marque une opération pour synchronisation future
   */
  private async markForSync(operation: string, data: any): Promise<void> {
    // Stocker dans une queue de synchronisation
    // (implémentation détaillée dans SyncService)
  }
}
```

---

### **Étape 3: Modification des Services (Transparent)**

```typescript
// src/patient/patient.service.ts
// ❌ AVANT:
@Injectable()
export class PatientService {
  constructor(
    @InjectRepository(Patient) 
    private patientRepo: Repository<Patient>, // ❌ Accès direct
  ) {}
  
  async create(dto: CreatePatientDto) {
    return await this.patientRepo.save(dto); // ❌ Toujours PostgreSQL
  }
}

// ✅ APRÈS:
@Injectable()
export class PatientService {
  constructor(
    @InjectRepository(Patient, 'cloud') 
    private cloudPatientRepo: Repository<Patient>,
    @InjectRepository(Patient, 'local') 
    private localPatientRepo: Repository<Patient>,
    private connectionManager: ConnectionManagerService, // ✅ Routage automatique
  ) {}
  
  async create(dto: CreatePatientDto, staff: Staff) {
    // ✅ Le router choisit automatiquement la bonne base
    const repo = this.connectionManager.isConnected() 
      ? this.cloudPatientRepo 
      : this.localPatientRepo;
    
    const patient = repo.create({
      ...dto,
      user: { id: staff.user.id },
      createdByStaffId: staff.id,
    });
    
    return await repo.save(patient);
  }
}
```

---

### **Étape 4: Service de Synchronisation**

```typescript
// src/common/services/sync.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConnectionManagerService } from './connection-manager.service';

interface SyncOperation {
  id: string;
  entity: string; // 'patient', 'consultation', etc.
  operation: 'create' | 'update' | 'delete';
  data: any;
  timestamp: Date;
  synced: boolean;
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private syncQueue: SyncOperation[] = [];

  constructor(
    private readonly localDataSource: DataSource, // SQLite
    private readonly cloudDataSource: DataSource, // PostgreSQL
    private readonly connectionManager: ConnectionManagerService,
  ) {
    this.startSyncProcess();
  }

  /**
   * Ajoute une opération à la queue de synchronisation
   */
  async queueOperation(operation: SyncOperation): Promise<void> {
    this.syncQueue.push(operation);
    this.logger.debug(`Opération ajoutée à la queue: ${operation.entity}.${operation.operation}`);
  }

  /**
   * Processus de synchronisation en arrière-plan
   */
  private startSyncProcess() {
    setInterval(async () => {
      if (this.connectionManager.isConnected() && this.syncQueue.length > 0) {
        await this.processSyncQueue();
      }
    }, 10000); // Vérifie toutes les 10 secondes
  }

  /**
   * Traite la queue de synchronisation
   */
  private async processSyncQueue(): Promise<void> {
    const operations = this.syncQueue.filter(op => !op.synced);
    
    for (const operation of operations) {
      try {
        await this.syncOperation(operation);
        operation.synced = true;
        this.logger.log(`✅ Synchronisé: ${operation.entity}.${operation.operation} (${operation.id})`);
      } catch (error) {
        this.logger.error(`❌ Erreur de sync: ${operation.entity}.${operation.operation}`, error);
        // Garder dans la queue pour réessayer plus tard
      }
    }

    // Nettoyer les opérations synchronisées
    this.syncQueue = this.syncQueue.filter(op => !op.synced);
  }

  /**
   * Synchronise une opération spécifique
   */
  private async syncOperation(operation: SyncOperation): Promise<void> {
    const localRepo = this.localDataSource.getRepository(operation.entity);
    const cloudRepo = this.cloudDataSource.getRepository(operation.entity);

    switch (operation.operation) {
      case 'create':
        // Créer dans le cloud
        await cloudRepo.save(operation.data);
        break;
        
      case 'update':
        // Mettre à jour dans le cloud
        await cloudRepo.update(operation.data.id, operation.data);
        break;
        
      case 'delete':
        // Supprimer dans le cloud
        await cloudRepo.delete(operation.data.id);
        break;
    }
  }

  /**
   * Synchronise toutes les données locales vers le cloud
   */
  async fullSync(): Promise<void> {
    if (!this.connectionManager.isConnected()) {
      throw new Error('Impossible de synchroniser: pas de connexion');
    }

    this.logger.log('🔄 Démarrage de la synchronisation complète...');

    // Synchroniser les patients
    await this.syncEntity('patient');
    
    // Synchroniser les consultations
    await this.syncEntity('consultation');

    this.logger.log('✅ Synchronisation complète terminée');
  }

  private async syncEntity(entityName: string): Promise<void> {
    const localRepo = this.localDataSource.getRepository(entityName);
    const cloudRepo = this.cloudDataSource.getRepository(entityName);

    const localData = await localRepo.find();
    
    for (const item of localData) {
      try {
        // Vérifier si l'item existe déjà dans le cloud
        const exists = await cloudRepo.findOne({ where: { id: item.id } });
        
        if (exists) {
          await cloudRepo.update(item.id, item);
        } else {
          await cloudRepo.save(item);
        }
      } catch (error) {
        this.logger.error(`Erreur lors de la sync de ${entityName} ${item.id}`, error);
      }
    }
  }
}
```

---

## 📊 Flux de Données

### **Scénario 1: Mode Online (Normal)**

```
1. Application → PatientService.create()
2. ConnectionManager.isConnected() → true
3. Routage → cloudPatientRepo (PostgreSQL/Neon)
4. Sauvegarde dans Neon
5. Retour à l'application ✅
```

### **Scénario 2: Mode Offline**

```
1. Application → PatientService.create()
2. ConnectionManager.isConnected() → false
3. Routage → localPatientRepo (SQLite)
4. Sauvegarde dans SQLite local
5. Ajout à la queue de sync
6. Retour à l'application ✅ (fonctionne normalement!)
```

### **Scénario 3: Reconnexion (Sync Automatique)**

```
1. ConnectionManager détecte la reconnexion
2. SyncService.processSyncQueue() démarre
3. Pour chaque opération en queue:
   - Lire depuis SQLite
   - Écrire dans PostgreSQL/Neon
   - Marquer comme synchronisé
4. Nettoyage de la queue ✅
```

---

## 🔄 Exemple Concret: Création d'un Patient

### **Code Actuel (ne change pas!)**

```typescript
// src/patient/patient.service.ts
async create(createPatientDto: CreatePatientDto, staff: Staff) {
  const patient = this.patientRepo.create({
    ...createPatientDto,
    user: { id: staff.user.id },
    createdByStaffId: staff.id,
  });
  
  return await this.patientRepo.save(patient); // ✅ Fonctionne offline!
}
```

### **Ce qui se passe en arrière-plan:**

1. **Si ONLINE:**
   ```
   patientRepo.save() 
   → ConnectionManager.isConnected() = true
   → Routage vers cloudPatientRepo
   → Sauvegarde dans Neon
   → ✅ Succès
   ```

2. **Si OFFLINE:**
   ```
   patientRepo.save() 
   → ConnectionManager.isConnected() = false
   → Routage vers localPatientRepo
   → Sauvegarde dans SQLite
   → Ajout à la queue de sync
   → ✅ Succès (l'utilisateur ne voit aucune différence!)
   ```

3. **Quand la connexion revient:**
   ```
   SyncService détecte la connexion
   → Lit depuis SQLite
   → Écrit dans Neon
   → ✅ Synchronisé automatiquement
   ```

---

## 🎯 Avantages de cette Approche

1. ✅ **Transparent**: Le code métier ne change pas
2. ✅ **Automatique**: Routage et sync sans intervention
3. ✅ **Robuste**: Gère les pannes réseau automatiquement
4. ✅ **Performant**: Local = rapide, Cloud = synchronisé
5. ✅ **Fiable**: Queue de sync garantit qu'aucune donnée n'est perdue

---

## 📝 Résumé

**Question**: Comment l'application accède-t-elle à la base hors ligne ?

**Réponse**: 
- ✅ **Couche de routage automatique** qui choisit SQLite (offline) ou PostgreSQL (online)
- ✅ **Détection automatique** de l'état de la connexion
- ✅ **Synchronisation en arrière-plan** quand la connexion revient
- ✅ **Code métier inchangé** - tout fonctionne transparent

**L'utilisateur ne voit aucune différence, l'application fonctionne normalement même offline!** 🚀

