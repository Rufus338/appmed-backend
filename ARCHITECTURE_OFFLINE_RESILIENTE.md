# 🏗️ Architecture Offline Résiliente - AppMed

## 📋 Vue d'Ensemble

Cette architecture transforme le mode offline de "solide" à **"résiliente, observable, auditable et juridiquement défendable"**.

---

## 🗂️ Structure des Fichiers

```
src/offline/
├── enums/
│   └── trust-level.enum.ts          # Niveaux de confiance (FULL, DEGRADED, LIMITED, BLOCKED)
├── entities/
│   ├── medical-audit-log.entity.ts   # Journal médico-légal chaîné
│   ├── kill-switch.entity.ts         # Kill-switch serveur
│   └── staff-cache.entity.ts         # Entités de cache SQLite
├── guards/
│   ├── staff.guard.offline.ts        # Guard adaptatif avec Trust Level
│   └── subscription.guard.offline.ts # Guard d'abonnement sécurisé
├── interfaces/
│   └── jwt-payload-offline.interface.ts # Payload JWT enrichi + Device Binding
├── repositories/
│   ├── base.repository.interface.ts   # Interface DDD Repository
│   └── abstract-routed.repository.ts  # Repository avec routage auto
├── services/
│   ├── auth-offline.service.ts       # Génération de tokens enrichis
│   ├── connection-manager.service.ts # Détection online/offline
│   ├── crypto-chain.service.ts       # Chaînage cryptographique
│   ├── device-fingerprint.service.ts # Device Binding
│   ├── emergency-mode.service.ts     # Mode urgence médicale
│   ├── kill-switch.service.ts        # Gestion kill-switch
│   ├── medical-audit.service.ts      # Journal médico-légal
│   ├── offline-metrics.service.ts    # Métriques et observabilité
│   └── sync.service.ts               # Synchronisation bidirectionnelle
├── offline.module.ts                  # Module principal
└── index.ts                           # Barrel export
```

---

## 🔐 1. Trust Level Dynamique

### Niveaux de Confiance

| Trust Level | Durée Offline | Actions Autorisées |
|-------------|---------------|-------------------|
| **FULL** | Online | Toutes les actions |
| **DEGRADED** | < 6h | CRUD normal (pas de suppression) |
| **LIMITED** | 6-24h | Lecture + création seulement |
| **BLOCKED** | > 24h | Lecture seule |

### Utilisation

```typescript
import { StaffGuardOffline, RequireCreate, RequireUpdate } from '../offline';

@Controller('patients')
@UseGuards(StaffGuardOffline, SubscriptionGuardOffline)
export class PatientController {
  @Post()
  @RequireCreate() // Vérifie canCreate selon le Trust Level
  async create(@Body() dto: CreatePatientDto) { ... }

  @Put(':id')
  @RequireUpdate() // Bloqué en mode LIMITED
  async update(@Param('id') id: number, @Body() dto: UpdatePatientDto) { ... }
}
```

---

## 🔒 2. Device Binding

### Principe

Chaque token est lié à un appareil spécifique via un `deviceId` calculé à partir de :
- User-Agent
- App Instance ID (UUID généré au premier lancement)
- Langue du système
- Timezone

### Payload JWT Enrichi

```typescript
interface JwtPayloadOffline {
  sub: number;                    // ID staff
  email: string;
  role: StaffRole;
  userId: number;                 // Tenant ID
  deviceId: string;               // Hash de l'appareil
  appInstanceId: string;          // UUID unique de l'app
  subscriptionStatus: string;
  subscriptionExpiresAt: number;
  subscriptionLimits: {...};
  permissions: string[];
  jti: string;                    // JWT ID pour révocation
  iat: number;
  exp: number;
}
```

---

## 🔗 3. Chaînage Cryptographique (Blockchain-like)

### Principe

Chaque opération offline est chaînée via un hash :

```
operation.hash = sha256(previousHash + JSON.stringify(operation.data))
```

### Avantages

- ✅ Aucune suppression possible
- ✅ Aucune modification possible
- ✅ Audit légal possible
- ✅ Détection de manipulation

### Utilisation

```typescript
const operation = cryptoChainService.createChainedOperation(
  previousHash,
  'CREATE',
  'Patient',
  patientId,
  patientData,
  staffId,
  tenantId,
  trustLevel,
);
```

---

## 📜 4. Journal Médico-Légal Inviolable

### Entité MedicalAuditLog

```typescript
@Entity('medical_audit_log')
export class MedicalAuditLog {
  actorId: number;
  actorEmail: string;
  actorRole: string;
  action: MedicalAuditAction;
  entityType: string;
  entityId: string;
  trustLevel: TrustLevel;
  isOnline: boolean;
  isEmergency: boolean;
  
  // Chaînage
  chainIndex: number;
  previousHash: string;
  hash: string;
  
  // Sync
  syncId: string;
  syncStatus: 'pending' | 'synced' | 'failed';
}
```

### Actions Auditées

- Patient: CREATE, READ, UPDATE, DELETE
- Consultation: CREATE, READ, UPDATE, DELETE, VALIDATE
- Ordonnance: CREATE, READ, UPDATE, DELETE, VALIDATE
- Examen: CREATE, READ, UPDATE, DELETE, RESULT
- Hospitalisation: ADMIT, UPDATE, DISCHARGE, FOLLOWUP
- Soins infirmiers: OBSERVATION, ACTION, MEDICATION
- Chirurgie: SCHEDULE, START, END, CANCEL
- Urgence: OVERRIDE, ACCESS
- Auth: LOGIN, LOGOUT, REFRESH, FAILED
- Sync: START, COMPLETE, CONFLICT, FAILED
- Sécurité: DEVICE_CHANGE, SUSPICIOUS, BLOCKED

---

## ⛔ 5. Kill-Switch Serveur

### Niveaux de Blocage

| Niveau | Description |
|--------|-------------|
| WARNING | Avertissement seulement (log) |
| WRITE_BLOCK | Blocage des créations |
| MODIFY_BLOCK | Blocage des modifications |
| READ_ONLY | Lecture seule |
| FULL_BLOCK | Aucun accès |

### Fonctionnement

1. Admin active le kill-switch depuis le cloud
2. Le blocage est stocké dans le cache local (signé HMAC)
3. Vérifié à chaque reconnexion
4. Peut expirer automatiquement

---

## 🧱 6. Repository Pattern DDD

### Architecture

```
┌─────────────────────────────────────┐
│           Application               │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│     PatientRepositoryRouter         │
│   (Routage automatique)             │
└──────┬──────────────────┬───────────┘
       │                  │
       ▼                  ▼
┌──────────────┐  ┌──────────────────┐
│ PostgreSQL   │  │     SQLite       │
│ (Online)     │  │   (Offline)      │
└──────────────┘  └──────────────────┘
```

### Règle Absolue

**❌ INTERDIT** : Accès direct aux repositories TypeORM
**✅ OBLIGATOIRE** : Passer par le RoutedRepository

---

## 🔄 7. Synchronisation Idempotente

### Principe

Chaque opération a un `syncId` UUID unique :

```typescript
interface PendingOperation {
  id: string;
  syncId: string;  // ← Garantit l'idempotence
  type: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: string;
  entityId: string;
  data: any;
  timestamp: number;
}
```

Le cloud rejette les doublons basés sur `syncId`.

---

## ⚔️ 8. Gestion des Conflits

### Politiques par Entité

| Entité | Politique |
|--------|-----------|
| Patient | MERGE (fusion intelligente) |
| Consultation | LAST_WRITE_WINS |
| Ordonnance | VERSION (versionnement) |
| Examen | LAST_WRITE_WINS |
| NurseObservation | LAST_WRITE_WINS |
| Hospitalization | MERGE |

---

## 📊 9. Métriques et Observabilité

### Métriques Collectées

```typescript
interface OfflineMetrics {
  // Temps offline
  currentOfflineDuration: number;
  totalOfflineTime: number;
  averageOfflineSession: number;
  
  // Opérations
  totalOperationsOffline: number;
  operationsPerHour: number;
  
  // Synchronisation
  pendingOperations: number;
  syncSuccessRate: number;
  conflictsTotal: number;
  
  // Trust Level
  currentTrustLevel: TrustLevel;
  timeInEachTrustLevel: Record<TrustLevel, number>;
  
  // Performance
  averageOperationDuration: number;
  cacheHitRate: number;
}
```

---

## 🚨 10. Mode Urgence Médicale

### Types d'Urgence

| Type | Durée Max | Permissions |
|------|-----------|-------------|
| VITAL | 2h | CRUD + Validation + Prescription |
| RELATIVE | 1h | CRUD + Prescription |
| DEFERRED | 30min | Lecture + Création |

### Activation

```typescript
const emergency = await emergencyModeService.activateEmergency(
  staffId,
  staffEmail,
  staffRole,
  EmergencyType.VITAL,
  'Arrêt cardiaque - Patient #123',
  TrustLevel.LIMITED,
  patientId,
);
```

### Audit Renforcé

Toutes les actions en mode urgence sont :
- Marquées `isEmergency: true`
- Enregistrées avec le contexte complet
- Exportables pour audit

---

## 🚀 Intégration dans l'Application

### 1. Importer le Module

```typescript
// app.module.ts
import { OfflineModule } from './offline';

@Module({
  imports: [
    OfflineModule,
    // ...
  ],
})
export class AppModule {}
```

### 2. Utiliser les Guards

```typescript
import {
  StaffGuardOffline,
  SubscriptionGuardOffline,
  RequireCreate,
} from './offline';

@Controller('consultations')
@UseGuards(StaffGuardOffline, SubscriptionGuardOffline)
export class ConsultationController {
  @Post()
  @RequireCreate()
  async create() { ... }
}
```

### 3. Générer des Tokens Enrichis

```typescript
const response = await authOfflineService.generateTokens(
  staff,
  subscription,
  request,
);
```

---

## 🎯 Résumé des Garanties

| Garantie | Mécanisme |
|----------|-----------|
| **Authenticité** | JWT signé + Device Binding |
| **Intégrité** | Chaînage cryptographique HMAC |
| **Non-répudiation** | Journal médico-légal inviolable |
| **Disponibilité** | Mode offline résilient |
| **Traçabilité** | Audit complet de chaque action |
| **Révocabilité** | Kill-switch + Blacklist |
| **Adaptabilité** | Trust Level dynamique |
| **Observabilité** | Métriques temps réel |

---

## 📋 Conformité

Cette architecture est conçue pour :

- ✅ **HIPAA** (USA) - Protection des données de santé
- ✅ **RGPD** (EU) - Protection des données personnelles
- ✅ **HDS** (France) - Hébergement de données de santé
- ✅ **Audit hospitalier** - Traçabilité complète
- ✅ **Contentieux juridique** - Preuves inviolables

---

## 🔧 Configuration

### Variables d'Environnement

```env
# JWT
JWT_SECRET=your-strong-secret-key-min-32-chars
JWT_REFRESH_SECRET=your-refresh-secret-key
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Offline
OFFLINE_MAX_DURATION_HOURS=24
OFFLINE_TRUST_DEGRADED_HOURS=6

# SQLite (cache local)
SQLITE_DATABASE=./data/appmed-offline.db
SQLITE_ENCRYPTION_KEY=your-sqlite-encryption-key
```

---

## 📚 Documentation Associée

- `SOLUTION_OFFLINE_DATABASE.md` - Options d'architecture
- `AUTHENTIFICATION_OFFLINE.md` - Authentification détaillée
- `SECURITE_OFFLINE.md` - Sécurité et protection
- `ENTITES_OFFLINE_PRIORISATION.md` - Priorisation des entités
- `PLAN_PRIORISATION_OFFLINE.md` - Plan d'implémentation

---

**Cette architecture est prête pour un déploiement hospitalier à grande échelle.** 🏥

