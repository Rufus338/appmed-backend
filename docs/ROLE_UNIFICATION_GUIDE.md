# Guide d'Unification des Rôles - Système Médical

## 📋 Vue d'ensemble

Ce guide détaille la **refactorisation complète du système de rôles** de l'application médicale pour éliminer les incohérences et créer un système unifié, robuste et maintenable.

## 🎯 Problèmes Résolus

### Avant l'Unification
- **3 systèmes de rôles différents** et incohérents :
  - `StaffRole`: MEDECIN, SECRETAIRE, INFIRMIER, LABO, ADMIN_LOCAL
  - `UserRole`: ADMIN, USER
  - `PermissionsService UserRole`: ADMIN, MANAGER, DOCTOR, NURSE, USER
- **Duplications** et conflits dans les contrôleurs
- **Permissions incohérentes** entre modules
- **Maintenance difficile** et erreurs fréquentes

### Après l'Unification
- **1 seul système unifié** basé sur `UnifiedRole`
- **Hiérarchie claire** et permissions cohérentes
- **Décorateurs spécialisés** pour chaque cas d'usage
- **Migration automatique** des données existantes

## 🏗️ Architecture du Nouveau Système

### 1. Enum Unifié - `UnifiedRole`

```typescript
export enum UnifiedRole {
  // Rôles médicaux
  MEDECIN = 'MEDECIN',          // Médecin/Docteur
  INFIRMIER = 'INFIRMIER',      // Infirmier/Nurse
  SECRETAIRE = 'SECRETAIRE',    // Secrétaire médical
  LABO = 'LABO',                // Technicien laboratoire
  
  // Rôles administratifs
  ADMIN_LOCAL = 'ADMIN_LOCAL',  // Admin local (manager)
  ADMIN = 'ADMIN',              // Super admin système
  
  // Rôle utilisateur standard
  USER = 'USER',                // Patient/Utilisateur standard
}
```

### 2. Hiérarchie des Rôles

```
ADMIN (niveau 6)           - Super administrateur
  ↓
ADMIN_LOCAL (niveau 5)     - Administrateur local / Manager
  ↓
MEDECIN (niveau 4)         - Médecin
  ↓
INFIRMIER (niveau 3)       - Infirmier
  ↓
SECRETAIRE/LABO (niveau 2) - Personnel technique
  ↓
USER (niveau 1)            - Patient/Utilisateur
```

### 3. Groupes de Rôles

```typescript
const RoleGroups = {
  MEDICAL_STAFF: [MEDECIN, INFIRMIER],           // Personnel médical
  ADMIN_STAFF: [ADMIN, ADMIN_LOCAL, SECRETAIRE], // Personnel administratif
  TECHNICAL_STAFF: [LABO],                       // Personnel technique
  ALL_STAFF: [tous sauf USER],                   // Tout le personnel
  PRESCRIBERS: [MEDECIN],                        // Peut prescrire
  MANAGERS: [ADMIN, ADMIN_LOCAL],                // Peut gérer
}
```

## 🔒 Système de Permissions

### Matrice de Permissions par Rôle

| Permission | ADMIN | ADMIN_LOCAL | MEDECIN | INFIRMIER | SECRETAIRE | LABO | USER |
|------------|-------|-------------|---------|-----------|------------|------|------|
| **Gestion du personnel** |
| STAFF_CREATE | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| STAFF_READ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Patients** |
| PATIENT_CREATE | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| PATIENT_READ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅* |
| **Consultations** |
| CONSULTATION_CREATE | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| CONSULTATION_READ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅* |
| **Prescriptions** |
| PRESCRIPTION_CREATE | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| PRESCRIPTION_READ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅* |
| **Examens et Laboratoire** |
| EXAM_CREATE | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| LAB_RESULT_CREATE | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |

*\* = Accès uniquement à ses propres données*

## 🛡️ Nouveaux Décorateurs de Sécurité

### Décorateurs Génériques

```typescript
// Rôles spécifiques
@Roles(UnifiedRole.MEDECIN, UnifiedRole.INFIRMIER)

// Permissions spécifiques
@RequirePermissions('patient:read', 'consultation:create')

// Accès aux propres données uniquement
@SelfOnly()
```

### Décorateurs Spécialisés

```typescript
// Personnel médical (MEDECIN, INFIRMIER, ADMIN_LOCAL, ADMIN)
@MedicalAccess()

// Administrateurs (ADMIN_LOCAL, ADMIN)
@AdminAccess()

// Prescription (MEDECIN uniquement)
@PrescriptionAccess()

// Tout le personnel (tous sauf USER)
@StaffAccess()

// Laboratoire (LABO, MEDECIN, ADMIN_LOCAL, ADMIN)
@LabAccess()
```

## 📝 Exemples d'Utilisation dans les Contrôleurs

### 1. Contrôleur Staff

```typescript
@Controller('staff')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StaffController {

  @Post()
  @AdminAccess()  // Seuls ADMIN et ADMIN_LOCAL
  async create(@Body() dto: CreateStaffDto) { }

  @Get()
  @StaffAccess()  // Tout le personnel
  async findAll() { }

  @Delete(':id')
  @Roles(UnifiedRole.ADMIN)  // Super admin uniquement
  async remove(@Param('id') id: number) { }
}
```

### 2. Contrôleur Consultation

```typescript
@Controller('consultations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ConsultationController {

  @Post()
  @Roles(UnifiedRole.MEDECIN)  // Médecins uniquement
  async create(@Body() dto: CreateConsultationDto) { }

  @Get()
  @MedicalAccess()  // Personnel médical
  async findAll() { }

  @Get('my')
  @SelfOnly()  // Accès aux propres données uniquement
  async getMyConsultations() { }
}
```

### 3. Contrôleur Ordonnances

```typescript
@Controller('prescriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PrescriptionController {

  @Post()
  @PrescriptionAccess()  // MEDECIN uniquement
  async create(@Body() dto: CreatePrescriptionDto) { }

  @Get()
  @MedicalAccess()  // Personnel médical
  async findAll() { }
}
```

### 4. Contrôleur Laboratoire

```typescript
@Controller('lab')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LabController {

  @Post('results')
  @LabAccess()  // LABO, MEDECIN, ADMIN_LOCAL, ADMIN
  async createResult(@Body() dto: CreateLabResultDto) { }

  @Get('results')
  @Roles(UnifiedRole.LABO, UnifiedRole.MEDECIN, UnifiedRole.ADMIN_LOCAL, UnifiedRole.ADMIN)
  async getResults() { }
}
```

## 🔄 Migration des Contrôleurs Existants

### Étapes de Migration

1. **Mettre à jour les imports** :
```typescript
// Ancien
import { Roles } from '../auth/decorators/roles.decorator';
import { StaffRole } from '../staff/staff.entity';

// Nouveau
import { 
  Roles, 
  MedicalAccess, 
  AdminAccess 
} from '../common/permissions/guards/roles.guard.unified';
import { UnifiedRole } from '../common/enums/roles.unified';
```

2. **Remplacer les anciens décorateurs** :
```typescript
// Ancien
@Roles('admin', 'manager')
@RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER)

// Nouveau
@AdminAccess()
@MedicalAccess()
```

3. **Utiliser les nouveaux rôles** :
```typescript
// Ancien
@Roles('doctor')

// Nouveau
@Roles(UnifiedRole.MEDECIN)
```

### Tableau de Correspondance

| Ancien | Nouveau | Décorateur Recommandé |
|--------|---------|----------------------|
| `'admin'` | `UnifiedRole.ADMIN` | `@Roles(UnifiedRole.ADMIN)` |
| `'manager'` | `UnifiedRole.ADMIN_LOCAL` | `@AdminAccess()` |
| `'doctor'` | `UnifiedRole.MEDECIN` | `@Roles(UnifiedRole.MEDECIN)` |
| `'nurse'` | `UnifiedRole.INFIRMIER` | `@Roles(UnifiedRole.INFIRMIER)` |
| `StaffRole.MEDECIN` | `UnifiedRole.MEDECIN` | `@Roles(UnifiedRole.MEDECIN)` |
| `['admin', 'manager']` | - | `@AdminAccess()` |
| `['doctor', 'nurse']` | - | `@MedicalAccess()` |

## 🗄️ Migration de Base de Données

### Script de Migration Automatique

La migration `UnifyRoleSystem1751720000000` gère automatiquement :

1. **Extension de la colonne role** (varchar(10) → varchar(20))
2. **Conversion des rôles existants** :
   - `'admin'` → `'ADMIN'`
   - `'user'` → `'USER'`
3. **Synchronisation staff → user** :
   - Les utilisateurs avec staff associé reçoivent le rôle de leur staff
4. **Mise à jour des contraintes** et index
5. **Logging de migration** pour audit

### Exécution de la Migration

```bash
# Générer la migration (déjà créée)
npm run migration:generate

# Exécuter la migration
npm run migration:run

# Rollback si nécessaire
npm run migration:revert
```

## 🧪 Tests et Validation

### Tests de Permissions

```typescript
describe('RolesGuard Unified', () => {
  it('should allow MEDECIN to create prescriptions', () => {
    // Test avec UnifiedRole.MEDECIN
  });

  it('should deny INFIRMIER from creating prescriptions', () => {
    // Test de refus pour INFIRMIER
  });

  it('should allow hierarchical access', () => {
    // Test qu'ADMIN peut accéder aux fonctions MEDECIN
  });
});
```

### Validation de l'Harmonisation

1. **Vérifier les imports** : Aucun import d'ancien système de rôles
2. **Tester les endpoints** : Tous les contrôleurs utilisent les nouveaux décorateurs
3. **Valider la hiérarchie** : Les admins peuvent accéder aux fonctions inférieures
4. **Contrôler les permissions** : Chaque rôle a les bonnes permissions

## 📊 Monitoring et Logs

### Logs de Sécurité

Le nouveau système log automatiquement :
- **Tentatives d'accès** avec succès/échec
- **Permissions vérifiées** avec contexte
- **Escalations hiérarchiques** automatiques
- **Migrations de rôles** avec audit trail

### Métriques de Monitoring

```typescript
// Exemple de logs générés
{
  "userId": 123,
  "userRole": "MEDECIN",
  "action": "ACCESS_GRANTED",
  "success": true,
  "timestamp": "2024-01-05T10:30:00Z",
  "metadata": {
    "requiredRoles": ["MEDECIN"],
    "endpoint": "/consultations",
    "method": "POST"
  }
}
```

## 🚀 Avantages du Nouveau Système

### 1. **Simplicité**
- Un seul enum à maintenir
- Décorateurs intuitifs et expressifs
- Documentation auto-générée

### 2. **Sécurité**
- Hiérarchie claire et prévisible
- Permissions granulaires et contextuelles
- Audit complet des accès

### 3. **Maintenabilité**
- Code centralisé et DRY
- Tests simplifiés
- Évolution facilitée

### 4. **Performance**
- Résolution de rôles optimisée
- Cache des permissions
- Guards unifiés

## 🔧 Outils de Développement

### Utilitaires RoleUtils

```typescript
// Vérifications rapides
RoleUtils.isMedicalRole(role)      // true pour MEDECIN, INFIRMIER
RoleUtils.canPrescribe(role)       // true pour MEDECIN
RoleUtils.isAdminRole(role)        // true pour ADMIN, ADMIN_LOCAL
RoleUtils.canManageRole(manager, target)  // Hiérarchie

// Conversions
RoleUtils.toUserRole(UnifiedRole.MEDECIN)     // 'doctor'
RoleUtils.fromUserRole('doctor')              // UnifiedRole.MEDECIN

// Groupes
RoleUtils.isInGroup(role, 'MEDICAL_STAFF')
```

### Générateur de Permissions

```typescript
// Service pour générer les permissions d'un endpoint
const permissions = permissionsService.getRolePermissions(UnifiedRole.MEDECIN);
// Retourne : ['patient:read', 'consultation:create', ...]
```

## 📋 Checklist de Migration

### Pour chaque Contrôleur :

- [ ] ✅ Imports mis à jour vers le nouveau système
- [ ] ✅ Remplacement des anciens décorateurs @Roles
- [ ] ✅ Utilisation des décorateurs spécialisés appropriés
- [ ] ✅ Tests de permissions mis à jour
- [ ] ✅ Documentation Swagger actualisée

### Validation Système :

- [ ] ✅ Migration de base de données exécutée
- [ ] ✅ Aucun import d'ancien système de rôles
- [ ] ✅ Tous les tests passent
- [ ] ✅ Logs de sécurité fonctionnels
- [ ] ✅ Performance validée

## 🎉 Résultat Final

Le nouveau système unifié offre :

- **🎯 Cohérence totale** dans toute l'application
- **🔒 Sécurité renforcée** avec permissions granulaires
- **🚀 Maintenance simplifiée** avec un code centralisé
- **📈 Évolutivité** pour de futurs rôles et permissions
- **🔍 Auditabilité complète** de tous les accès

Cette unification constitue une base solide pour le développement futur et la maintenance de l'application médicale. 