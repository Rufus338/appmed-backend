# 🔐 Système de Permissions Centralisé - Guide Complet

## 📋 Vue d'ensemble

Le système de permissions centralisé d'AppMed permet une gestion fine et cohérente des accès aux ressources selon les rôles du personnel médical.

### 🎯 Objectifs
- **Centralisation** : Toutes les permissions dans un seul endroit
- **Cohérence** : Règles uniformes à travers l'application
- **Maintenabilité** : Modifications faciles des permissions
- **Sécurité** : Contrôle strict des accès
- **Audit** : Traçabilité des autorisations

---

## 🏗️ Architecture

### Structure des fichiers
```
src/common/permissions/
├── permissions.constants.ts      # Matrice des permissions
├── permissions.service.ts        # Service de validation
├── permissions.module.ts         # Module global
├── decorators/
│   └── permissions.decorator.ts  # Décorateurs pour contrôleurs
├── guards/
│   └── permissions.guard.ts      # Guard intelligent
└── examples/
    └── usage-examples.ts         # Exemples d'utilisation
```

---

## 📊 Matrice de Permissions

### Rôles disponibles
- **MEDECIN** : Médecin
- **INFIRMIER** : Infirmier(ère)
- **SECRETAIRE** : Secrétaire médical(e)
- **LABO** : Technicien laboratoire
- **ADMIN_LOCAL** : Administrateur local

### Actions disponibles
```typescript
enum Permission {
  // CRUD de base
  CREATE, READ, UPDATE, DELETE,
  
  // Actions spécialisées
  VALIDATE, EXPORT, TRANSFER, ARCHIVE, 
  ANALYZE, PRESCRIBE, ADMINISTER,
  
  // Actions administratives
  MANAGE_STAFF, VIEW_STATISTICS, MANAGE_STRUCTURE
}
```

### Ressources métier
```typescript
enum ResourceType {
  PATIENT, CONSULTATION, EXAMINATION, PRESCRIPTION,
  MEDICAL_RECORD, SURGICAL_ACT, NURSE_OBSERVATION,
  NURSE_ACTION, MEDICATION_ADMINISTRATION,
  DASHBOARD, STAFF
}
```

---

## 🎨 Utilisation des Décorateurs

### 1. Décorateurs basiques

```typescript
@Controller('patients')
@UseGuards(PermissionsGuard)
export class PatientController {

  // Permission simple
  @Get()
  @RequirePermission(ResourceType.PATIENT, Permission.READ)
  async getPatients() { }

  // Permissions multiples (toutes requises)
  @Post()
  @RequirePermissions(ResourceType.PATIENT, Permission.CREATE, Permission.VALIDATE)
  async createPatient() { }
}
```

### 2. Décorateurs sémantiques

```typescript
// Lecture seule pour tous les rôles autorisés
@Get('consultations')
@ReadOnlyAccess(ResourceType.CONSULTATION)
async getConsultations() { }

// Accès médical complet (CREATE + READ + UPDATE + VALIDATE)
@Post('consultations')
@MedicalAccess(ResourceType.CONSULTATION)
async createConsultation() { }

// Accès infirmier (CREATE + READ + UPDATE + ADMINISTER)
@Post('observations')
@NurseAccess(ResourceType.NURSE_OBSERVATION)
async createObservation() { }

// Accès administrateur (MANAGE_STAFF + MANAGE_STRUCTURE + VIEW_STATISTICS)
@Get('dashboard')
@AdminAccess(ResourceType.DASHBOARD)
async getDashboard() { }
```

### 3. Permissions contextuelles

```typescript
// Seul le propriétaire peut modifier (+ certains rôles)
@Patch('consultations/:id')
@RequireOwnership(ResourceType.CONSULTATION, Permission.UPDATE)
async updateOwnConsultation() { }

// Limité à la même structure
@Get('patients/structure')
@StructureOnly(ResourceType.PATIENT, Permission.READ)
async getPatientsOfMyStructure() { }

// Avec conditions métier
@Delete('patients/:id')
@ConditionalPermission(ResourceType.PATIENT, Permission.DELETE, ['isActive'])
async deletePatient() { }
```

---

## 🔧 Utilisation Programmatique

### Dans un service

```typescript
@Injectable()
export class MonService {
  constructor(private permissionsService: PermissionsService) {}

  async checkPermissions(staffContext: StaffContext) {
    // Vérification simple
    const canRead = this.permissionsService.hasPermission(
      staffContext,
      ResourceType.PATIENT,
      Permission.READ
    );

    if (!canRead.allowed) {
      throw new ForbiddenException(canRead.reason);
    }

    // Vérifications multiples
    const canManage = this.permissionsService.hasMultiplePermissions(
      staffContext,
      ResourceType.CONSULTATION,
      [Permission.CREATE, Permission.UPDATE],
      true // toutes requises
    );

    // Application stricte (lance exception)
    this.permissionsService.enforcePermission(
      staffContext,
      ResourceType.CONSULTATION,
      Permission.CREATE
    );

    // Rapport complet pour audit
    const report = this.permissionsService.generatePermissionReport(staffContext);
    return report;
  }
}
```

---

## 📋 Matrice Détaillée par Module

### PATIENT
| Action | MEDECIN | INFIRMIER | SECRETAIRE | LABO | ADMIN_LOCAL |
|--------|---------|-----------|------------|------|-------------|
| CREATE | ✅ | ❌ | ✅ | ❌ | ✅ |
| READ | ✅ | ✅ | ✅ | ❌ | ✅ |
| UPDATE | ✅ | ❌ | ✅ | ❌ | ✅ |
| DELETE | ✅ | ❌ | ✅ | ❌ | ✅ |
| TRANSFER | ✅ | ❌ | ❌ | ❌ | ✅ |
| EXPORT | ✅ | ❌ | ✅ | ❌ | ✅ |
| ARCHIVE | ✅ | ❌ | ❌ | ❌ | ✅ |

### CONSULTATION
| Action | MEDECIN | INFIRMIER | SECRETAIRE | LABO | ADMIN_LOCAL |
|--------|---------|-----------|------------|------|-------------|
| CREATE | ✅ | ❌ | ❌ | ❌ | ❌ |
| READ | ✅ | ✅ | ❌ | ❌ | ✅ |
| UPDATE | ✅ | ❌ | ❌ | ❌ | ❌ |
| DELETE | ✅ | ❌ | ❌ | ❌ | ❌ |
| VALIDATE | ✅ | ❌ | ❌ | ❌ | ❌ |
| EXPORT | ✅ | ✅ | ❌ | ❌ | ✅ |
| ANALYZE | ✅ | ❌ | ❌ | ❌ | ❌ |

### EXAMINATION
| Action | MEDECIN | INFIRMIER | SECRETAIRE | LABO | ADMIN_LOCAL |
|--------|---------|-----------|------------|------|-------------|
| CREATE | ✅ | ❌ | ❌ | ✅ | ❌ |
| READ | ✅ | ❌ | ❌ | ✅ | ✅ |
| UPDATE | ✅ | ❌ | ❌ | ✅ | ❌ |
| DELETE | ✅ | ❌ | ❌ | ✅ | ✅ |
| VALIDATE | ✅ | ❌ | ❌ | ❌ | ❌ |
| ANALYZE | ✅ | ❌ | ❌ | ✅ | ❌ |

### NURSE_OBSERVATION & NURSE_ACTION
| Action | MEDECIN | INFIRMIER | SECRETAIRE | LABO | ADMIN_LOCAL |
|--------|---------|-----------|------------|------|-------------|
| CREATE | ❌ | ✅ | ❌ | ❌ | ❌ |
| READ | ✅ | ✅ | ❌ | ❌ | ✅ |
| UPDATE | ✅ | ✅ | ❌ | ❌ | ✅ |
| DELETE | ❌ | ✅ | ❌ | ❌ | ✅ |
| ADMINISTER | ❌ | ✅ | ❌ | ❌ | ❌ |

### DASHBOARD & STAFF
| Action | MEDECIN | INFIRMIER | SECRETAIRE | LABO | ADMIN_LOCAL |
|--------|---------|-----------|------------|------|-------------|
| MANAGE_STAFF | ❌ | ❌ | ❌ | ❌ | ✅ |
| VIEW_STATISTICS | ❌ | ❌ | ❌ | ❌ | ✅ |
| MANAGE_STRUCTURE | ❌ | ❌ | ❌ | ❌ | ✅ |

---

## 🚀 Intégration

### 1. Dans app.module.ts
```typescript
import { PermissionsModule } from './common/permissions/permissions.module';

@Module({
  imports: [
    PermissionsModule, // Module global
    // ... autres modules
  ],
})
export class AppModule {}
```

### 2. Dans un contrôleur
```typescript
import { PermissionsGuard } from '../common/permissions/guards/permissions.guard';
import { RequirePermission } from '../common/permissions/decorators/permissions.decorator';
import { Permission, ResourceType } from '../common/permissions/permissions.constants';

@Controller('mon-module')
@UseGuards(PermissionsGuard)
export class MonController {
  
  @Get()
  @RequirePermission(ResourceType.PATIENT, Permission.READ)
  async getItems() {
    // Logique métier
  }
}
```

---

## 🧪 Tests et Validation

### Script de test des permissions
```typescript
import { PermissionsService } from './permissions.service';
import { StaffRole } from '../../staff/staff.entity';

const testPermissions = async () => {
  const service = new PermissionsService();
  
  const medecinContext = {
    staffId: 1,
    staffRole: StaffRole.MEDECIN,
    structureId: 1,
    userId: 1,
    email: 'medecin@test.com'
  };

  // Test création consultation
  const canCreate = service.hasPermission(
    medecinContext,
    ResourceType.CONSULTATION,
    Permission.CREATE
  );
  
  console.log('Médecin peut créer consultation:', canCreate.allowed); // true
  
  // Test rapport complet
  const report = service.generatePermissionReport(medecinContext);
  console.log('Rapport permissions médecin:', report);
};
```

---

## 🔍 Débogage et Logs

Le système génère des logs détaillés :

```
[PermissionsGuard] Permission accordée: MEDECIN peut CREATE sur CONSULTATION
[PermissionsGuard] Permission refusée: INFIRMIER (ID: 2) tentative CREATE sur CONSULTATION. Raison: Rôle 'INFIRMIER' non autorisé
[PermissionsService] Génération rapport permissions pour MEDECIN (ID: 1)
```

---

## 📈 Évolutions Futures

### Permissions dynamiques
- Permissions basées sur le temps (heures de garde)
- Permissions basées sur la géolocalisation
- Permissions temporaires avec expiration

### Intégrations avancées
- Audit trails complets
- Notifications de violations
- Machine learning pour détection d'anomalies

---

## ❓ FAQ

**Q: Comment ajouter une nouvelle permission ?**
R: Ajouter l'action dans l'enum `Permission` et mettre à jour `PERMISSION_MATRIX`.

**Q: Comment modifier les permissions d'un rôle ?**
R: Modifier directement `PERMISSION_MATRIX` dans `permissions.constants.ts`.

**Q: Le système supporte-t-il les permissions hiérarchiques ?**
R: Actuellement non, mais cela peut être ajouté dans `checkContextualPermissions()`.

**Q: Peut-on avoir des permissions temporaires ?**
R: Pas encore, mais l'architecture le permet via `additionalChecks`.

---

*✅ Système de permissions centralisé opérationnel - Tous les modules peuvent maintenant utiliser une approche cohérente et sécurisée !* 