# 🔐 Améliorations de l'Authentification Staff

## 📋 Problèmes Identifiés

### 1. **Incohérences dans les Payloads JWT**
- **Ancien système** : `{ sub: staffId, role: staffRole, userId: structureId }`
- **Auth principal** : `{ sub: userId, role: userRole }`
- **Problème** : Utilisation différente du champ `sub`

### 2. **Mapping Incohérent dans les Decorators**
```typescript
// ❌ ANCIEN - Incohérent
const jwtPayload = request.user; // Contient { id: staffId, role: role, userId: userId }
return {
  id: jwtPayload.id,           // Staff ID
  userId: jwtPayload.userId,   // User ID (structure ID)
  user: { id: jwtPayload.userId }
};
```

### 3. **Duplication de Logique**
- 3 guards différents avec logiques similaires
- Complexité inutile dans la validation
- Pas de stratégie unifiée

## 🚀 Solutions Proposées

### 1. **Stratégie JWT Unifiée**

```typescript
// ✅ NOUVEAU - Cohérent
export interface StaffJwtPayload {
  sub: number;        // Staff ID (cohérent avec auth principal)
  staffRole: string;  // Role du staff
  structureId: number; // ID de la structure
  type: 'staff';      // Type de token pour différenciation
}
```

### 2. **Guard Simplifié**

```typescript
// ✅ NOUVEAU - Simple et efficace
@Injectable()
export class UnifiedStaffGuard extends AuthGuard('staff-jwt-unified') {
  // Logique simplifiée avec validation automatique
}
```

### 3. **Decorators Cohérents**

```typescript
// ✅ NOUVEAU - Interface claire
export interface StaffContext {
  staffId: number;
  staffRole: string;
  structureId: number;
  email: string;
  nom: string;
  structure: {
    id: number;
    name?: string;
    email: string;
  };
}
```

## 🔄 Migration

### Étape 1: Mise à jour du Service

```typescript
// Nouveau payload JWT cohérent
const payload: StaffJwtPayload = {
  sub: staff.id,              // Staff ID (cohérent)
  staffRole: staff.role,      // Rôle du staff
  structureId: staff.user.id, // ID de la structure
  type: 'staff',              // Type de token
};
```

### Étape 2: Utilisation des Nouveaux Guards

```typescript
// ✅ NOUVEAU - Simple et clair
@UseGuards(UnifiedStaffGuard)
@StaffRoles(StaffRole.ADMIN_LOCAL)
async createStaff(@GetStaffId() staffId: number) {
  // Logique métier
}
```

### Étape 3: Decorators Améliorés

```typescript
// ✅ NOUVEAU - Accès facile aux données
@Get('profile')
@UseGuards(UnifiedStaffGuard)
getProfile(
  @GetStaffUnified() staff: StaffContext,
  @GetStaffId() staffId: number,
  @GetStructureId() structureId: number,
) {
  return { staff, staffId, structureId };
}
```

## 🏗️ Architecture Améliorée

```mermaid
graph TD
    A[Client] -->|JWT Token| B[UnifiedStaffGuard]
    B --> C[UnifiedStaffJwtStrategy]
    C --> D[StaffService.findById]
    D --> E[Validation & Context]
    E --> F[Controller Method]
    
    G[StaffContext] --> H[GetStaffUnified]
    G --> I[GetStaffId]
    G --> J[GetStructureId]
    
    K[Payload Structure] --> L["{ sub: staffId, staffRole, structureId, type: 'staff' }"]
```

## 📊 Avantages

### 1. **Cohérence**
- Structure JWT unifiée
- Mapping cohérent dans tous les decorators
- Terminologie standardisée

### 2. **Simplicité**
- Un seul guard au lieu de 3
- Interface claire pour le contexte staff
- Moins de code à maintenir

### 3. **Sécurité**
- Validation automatique du type de token
- Vérification de la correspondance structure
- Gestion des erreurs centralisée

### 4. **Facilité d'utilisation**
- Decorators spécialisés pour accès rapide
- Interface TypeScript pour autocomplétion
- Documentation intégrée

## 🔧 Exemple d'Utilisation

### Connexion Staff

```typescript
POST /staff/v2/login
{
  "email": "medecin@hopital.com",
  "password": "password123"
}

// Réponse
{
  "access_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "staff": { /* données staff */ },
  "structure": { /* données structure */ }
}
```

### Utilisation dans les Contrôleurs

```typescript
@Controller('patients')
export class PatientController {
  
  @Get()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN, StaffRole.INFIRMIER)
  async getPatients(
    @GetStructureId() structureId: number,
    @GetStaffRole() role: string,
  ) {
    return this.patientService.findByStructure(structureId, role);
  }
  
  @Post()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN)
  async createPatient(
    @Body() dto: CreatePatientDto,
    @GetStaffUnified() staff: StaffContext,
  ) {
    return this.patientService.create(dto, staff);
  }
}
```

## 🎯 Recommandations

### 1. **Migration Progressive**
- Déployer la v2 en parallèle de l'existant
- Migrer progressivement les endpoints
- Supprimer l'ancienne version après tests

### 2. **Tests**
- Tests unitaires pour chaque composant
- Tests d'intégration pour les flows complets
- Tests de performance pour valider l'amélioration

### 3. **Documentation**
- Mettre à jour la documentation API
- Guides de migration pour les développeurs
- Exemples d'utilisation dans Postman

### 4. **Monitoring**
- Logs détaillés pour le debugging
- Métriques de performance
- Alertes sur les erreurs d'authentification

## 🔄 Plan de Déploiement

1. **Phase 1** : Implémentation des nouveaux composants
2. **Phase 2** : Tests et validation
3. **Phase 3** : Déploiement en parallèle (v2)
4. **Phase 4** : Migration des clients
5. **Phase 5** : Suppression de l'ancienne version

Cette approche garantit une transition en douceur tout en améliorant significativement la cohérence et la facilité d'utilisation du système d'authentification staff. 