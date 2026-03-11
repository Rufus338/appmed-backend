# 🔄 Migration Architecture Staff : Ancien → Nouveau Modèle

## 📊 Vue d'ensemble de la transition

Ce document explique comment l'**ancienne entité `Staff`** (monolithique, limitée à une structure) s'intègre avec la **nouvelle architecture** (`Identity`, `AuthAccount`, `StaffMembership`, `MembershipRole`) qui permet le multi-tenant sécurisé.

---

## 🏗️ ANCIEN MODÈLE (Actuel)

### Entité `Staff` (`staff.entity.ts`)

```typescript
Staff {
  id: number
  publicId: string (UUID)
  nom: string
  prenom?: string
  email: string              // ⚠️ UNIQUE PAR STRUCTURE seulement
  password: string           // ⚠️ Par structure
  role: StaffRole            // ⚠️ UN SEUL rôle
  user: User (ManyToOne)     // ⚠️ 1 structure seulement
  telephone: string
  positionTitle: string
  matricule: string          // ⚠️ Unique par structure
  departmentId?: number
  numeroOrdre?: string       // ⚠️ Mélangé avec Identity
  isActive: boolean
  isDeleted: boolean
  lastLoginAt?: Date
  ...
}
```

### ❌ Limitations critiques

1. **1 staff = 1 structure** : Un médecin ne peut pas travailler dans plusieurs hôpitaux avec le même compte
2. **Email dupliqué** : `email` unique par structure → même personne peut avoir plusieurs comptes avec même email
3. **Password par structure** : Un staff avec 3 structures = 3 mots de passe différents
4. **Rôle unique** : Pas de hiérarchie (ex: Chef de service + Superviseur + Médecin simple)
5. **Identité mélangée** : `numeroOrdre`, `nom`, `prenom` dans `Staff` au lieu d'être dans une `Identity` globale

---

## ✅ NOUVEAU MODÈLE (Target)

### Architecture en 4 couches

```
┌─────────────────────────────────────────┐
│  1. Identity (RGPD - Personne physique) │
│     - id: UUID                          │
│     - fullName                          │
│     - phone (optionnel)                 │
│     - verified                          │
└─────────────────────────────────────────┘
              ↓ (1:1)
┌─────────────────────────────────────────┐
│  2. AuthAccount (Authentification)      │
│     - id: UUID                          │
│     - email (GLOBAL UNIQUE)             │
│     - passwordHash (GLOBAL)             │
│     - mfaEnabled                        │
│     - identityId (FK)                   │
└─────────────────────────────────────────┘
              ↓ (1:N)
┌─────────────────────────────────────────┐
│  3. StaffMembership (Pivot multi-tenant)│
│     - id: UUID                          │
│     - identityId (FK)                   │
│     - structureId (FK)                  │
│     - departmentId (FK, optionnel)      │
│     - status (ACTIVE|SUSPENDED|...)     │
│     - startDate / endDate               │
└─────────────────────────────────────────┘
              ↓ (1:N)
┌─────────────────────────────────────────┐
│  4. MembershipRole (Multi-rôles)        │
│     - id: UUID                          │
│     - membershipId (FK)                 │
│     - role (ADMIN_HOPITAL|MEDECIN_...)  │
│     - scope (GLOBAL|DEPARTMENT|...)     │
│     - validFrom / validTo               │
└─────────────────────────────────────────┘
```

### ✅ Avantages

1. **Multi-structure** : Une `Identity` peut avoir N `StaffMembership` dans N structures
2. **Email global unique** : `1 email = 1 AuthAccount = 1 Identity` (contrainte DB)
3. **Password global** : Un seul mot de passe pour toutes les structures
4. **Multi-rôles** : Un `StaffMembership` peut avoir N `MembershipRole` avec scope/temporalité
5. **Séparation RGPD** : `Identity` minimal, données métier dans `StaffMembership`

---

## 🔄 MAPPING Ancien → Nouveau

### Correspondance des champs

| Ancien `Staff`   | Nouveau Modèle                         | Notes                             |
| ---------------- | -------------------------------------- | --------------------------------- |
| `id`             | `Identity.id` (UUID)                   | Migration: générer UUID           |
| `publicId`       | `Identity.id`                          | Plus besoin de publicId séparé    |
| `nom` + `prenom` | `Identity.fullName`                    | Concaténation                     |
| `email`          | `AuthAccount.email`                    | **GLOBAL UNIQUE** (contrainte DB) |
| `password`       | `AuthAccount.passwordHash`             | **GLOBAL** (pas par structure)    |
| `user` (FK)      | `StaffMembership.structureId`          | **1:N possible**                  |
| `role`           | `MembershipRole.role`                  | **1:N possible** (multi-rôles)    |
| `departmentId`   | `StaffMembership.departmentId`         | Même logique                      |
| `telephone`      | `Identity.phone`                       | Déplacé                           |
| `positionTitle`  | `StaffMembership.positionTitle`        | Ajouté dans nouveau modèle        |
| `matricule`      | `StaffMembership.matricule`            | Unique par structure              |
| `numeroOrdre`    | `ProfessionalCredential.licenseNumber` | **Séparé** (extensibilité)        |
| `isActive`       | `StaffMembership.status`               | ACTIVE vs SUSPENDED               |
| `isDeleted`      | `StaffMembership.status`               | TERMINATED                        |
| `lastLoginAt`    | `AuthAccount.lastLoginAt`              | Global (pas par structure)        |

---

## 📝 STRATÉGIE DE MIGRATION

### Phase 1 : Coexistence (Transition)

Pendant la transition, les deux modèles coexistent :

```typescript
// ✅ Ancien endpoint fonctionne encore
POST / api / staff / login; // Utilise StaffService.login()

// ✅ Nouveau endpoint disponible
POST / api / auth / secure / login; // Utilise AuthSecureService.authenticate()
```

### Phase 2 : Migration des données

Script de migration SQL/Python à exécuter :

```sql
-- Étape 1: Créer Identity pour chaque staff unique (dédupliquer par email)
INSERT INTO identity (id, full_name, phone, verified, created_at)
SELECT
  gen_random_uuid(),
  CONCAT(COALESCE(prenom, ''), ' ', nom) as full_name,
  telephone,
  TRUE,  -- Considéré vérifié si déjà actif
  MIN(created_at)  -- Date première création
FROM staff
WHERE is_deleted = FALSE
GROUP BY LOWER(email), nom, prenom, telephone;

-- Étape 2: Créer AuthAccount (1 par email unique)
INSERT INTO auth_account (id, email, password_hash, identity_id, is_active, created_at)
SELECT
  gen_random_uuid(),
  LOWER(s.email),
  s.password,  -- Déjà hashé
  i.id,        -- FK vers identity créée
  s.is_active,
  MIN(s.created_at)
FROM staff s
JOIN identity i ON i.full_name = CONCAT(COALESCE(s.prenom, ''), ' ', s.nom)
WHERE s.is_deleted = FALSE
GROUP BY LOWER(s.email), s.password, i.id, s.is_active;

-- Étape 3: Créer StaffMembership (1 par staff)
INSERT INTO staff_membership (
  id, identity_id, structure_id, department_id,
  status, start_date, created_at
)
SELECT
  gen_random_uuid(),
  aa.identity_id,
  s.user_id::uuid,  -- Convertir user_id en UUID si nécessaire
  s.department_id::uuid,
  CASE
    WHEN s.is_active = TRUE THEN 'ACTIVE'
    ELSE 'SUSPENDED'
  END,
  s.created_at,
  s.created_at
FROM staff s
JOIN auth_account aa ON LOWER(aa.email) = LOWER(s.email);

-- Étape 4: Créer MembershipRole (1 par staff)
INSERT INTO membership_role (
  id, membership_id, role, scope,
  valid_from, is_active, assigned_at
)
SELECT
  gen_random_uuid(),
  sm.id,
  -- Mapping ancien StaffRole → nouveau rôle
  CASE s.role
    WHEN 'ADMIN_LOCAL' THEN 'ADMIN_HOPITAL'
    WHEN 'MEDECIN' THEN 'MEDECIN_SIMPLE'
    WHEN 'INFIRMIER' THEN 'INFIRMIER_SIMPLE'
    ELSE s.role::varchar
  END,
  'GLOBAL',  -- Scope par défaut
  s.created_at,
  s.is_active,
  s.created_at
FROM staff s
JOIN staff_membership sm ON sm.structure_id = s.user_id::uuid;

-- Étape 5: Créer ProfessionalCredential si numeroOrdre existe
INSERT INTO professional_credential (
  id, identity_id, type, license_number,
  country, verified, status, valid_from
)
SELECT
  gen_random_uuid(),
  aa.identity_id,
  CASE s.role
    WHEN 'MEDECIN' THEN 'MEDICAL'
    WHEN 'INFIRMIER' THEN 'NURSING'
    WHEN 'PHARMACIEN' THEN 'PHARMACY'
    ELSE 'MEDICAL'
  END,
  s.numero_ordre,
  'FR',  -- Par défaut
  TRUE,
  'ACTIVE',
  s.created_at
FROM staff s
JOIN auth_account aa ON LOWER(aa.email) = LOWER(s.email)
WHERE s.numero_ordre IS NOT NULL AND s.numero_ordre <> '';
```

### Phase 3 : Refactoring du code

#### 3.1 Service : `StaffService` → `StaffMembershipService`

```typescript
// ❌ ANCIEN
async login(dto: LoginStaffDto) {
  const staff = await this.staffRepo.findOne({
    where: { email: dto.email }
  });
  // Vérification password, génération JWT...
}

// ✅ NOUVEAU (utilise AuthSecureService)
async login(dto: LoginStaffDto) {
  // Étape 1: Authentifier AuthAccount
  const authResult = await this.authSecureService.authenticate({
    email: dto.email,
    password: dto.password
  });

  // Étape 2: Retourner structures disponibles
  return {
    tempToken: authResult.tempToken,
    availableStructures: authResult.availableStructures
  };
}
```

#### 3.2 Controller : Mise à jour des endpoints

```typescript
// ❌ ANCIEN
@Post('register')
@UseGuards(StaffGuard)
create(@Body() dto: CreateStaffDto, @GetStaff() staff: any) {
  return this.staffService.create(dto, staff.user);
}

// ✅ NOUVEAU
@Post('register')
@UseGuards(SecureAuthGuard, RoleGuard(['ADMIN_HOPITAL']))
async create(
  @Body() dto: CreateStaffMembershipDto,
  @GetCurrentMembership() membership: StaffMembership
) {
  return this.staffMembershipService.create(dto, membership.structureId);
}
```

#### 3.3 Guards : Migration vers `AccessDecisionService`

```typescript
// ❌ ANCIEN
@Injectable()
export class StaffGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const staff = request.user; // JWT payload
    return staff && staff.role === StaffRole.ADMIN_LOCAL;
  }
}

// ✅ NOUVEAU
@Injectable()
export class SecureAuthGuard implements CanActivate {
  constructor(
    private accessDecisionService: AccessDecisionService,
    private jwtSecureService: JwtSecureService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractToken(request);

    // Vérifier JWT + Token binding
    const payload = await this.jwtSecureService.verify(token, {
      deviceFingerprint: request.headers['x-device-fingerprint'],
      userAgent: request.headers['user-agent'],
    });

    // Décision centralisée
    return await this.accessDecisionService.decide({
      identityId: payload.sub,
      membershipId: payload.membershipId,
      structureId: payload.structureId,
      action: request.method + ':' + request.path,
      resource: null,
      context: request,
    });
  }
}
```

---

## 🧪 TESTS : Adaptation nécessaire

### `staff.controller.spec.ts`

```typescript
// ❌ ANCIEN
const mockStaffService = () => ({
  findAllByUser: jest.fn(),
  create: jest.fn(),
});

beforeEach(async () => {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [StaffController],
    providers: [
      {
        provide: StaffService,
        useFactory: mockStaffService,
      },
      {
        provide: getRepositoryToken(Staff),
        useValue: {},
      },
    ],
  }).compile();
});

// ✅ NOUVEAU
const mockStaffMembershipService = () => ({
  findAllByStructure: jest.fn(),
  create: jest.fn(),
});

const mockAccessDecisionService = () => ({
  decide: jest.fn().mockResolvedValue(true),
});

beforeEach(async () => {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [StaffMembershipController],
    providers: [
      {
        provide: StaffMembershipService,
        useFactory: mockStaffMembershipService,
      },
      {
        provide: AccessDecisionService,
        useFactory: mockAccessDecisionService,
      },
      {
        provide: getRepositoryToken(StaffMembership),
        useValue: {},
      },
      {
        provide: getRepositoryToken(Identity),
        useValue: {},
      },
    ],
  }).compile();
});
```

---

## ⚠️ POINTS D'ATTENTION CRITIQUES

### 1. Emails dupliqués

**Problème** : L'ancien modèle permettait `email` unique par structure, donc un même email peut exister 3 fois (3 structures).

**Solution** :

- Avant migration : détecter les doublons
- Grouper par email → créer 1 `Identity` + 1 `AuthAccount`
- Créer N `StaffMembership` (1 par structure)

### 2. Mots de passe différents

**Problème** : Un staff avec 3 structures peut avoir 3 mots de passe différents.

**Solution** :

- Prendre le plus récent (ou demander réinitialisation)
- Envoyer email au staff pour définir nouveau mot de passe global

### 3. Rôles incompatibles

**Problème** : `StaffRole` ancien (ex: `MEDECIN`) ne correspond pas exactement au nouveau (ex: `MEDECIN_SIMPLE`).

**Solution** : Table de mapping dans le script de migration :

```typescript
const roleMapping = {
  MEDECIN: 'MEDECIN_SIMPLE',
  ADMIN_LOCAL: 'ADMIN_HOPITAL',
  INFIRMIER: 'INFIRMIER_SIMPLE',
  // ...
};
```

### 4. Dépendances existantes

**Problème** : Le code existant utilise `Staff` partout (controllers, services, guards, DTOs).

**Solution** :

- Créer une couche d'**adapter/compatibilité** temporaire
- Mapper `StaffMembership` → `Staff` pour l'ancien code
- Migrer progressivement module par module

---

## 🚀 PLAN D'IMPLÉMENTATION RECOMMANDÉ

### Semaine 1-2 : Préparation

- [ ] Script de détection doublons (emails, matricules)
- [ ] Script de migration SQL validé en dev
- [ ] Tests de migration sur données de test

### Semaine 3-4 : Coexistence

- [ ] Implémenter nouveaux services (`AuthSecureService`, `StaffMembershipService`)
- [ ] Implémenter nouveaux guards (`SecureAuthGuard`, `AccessDecisionService`)
- [ ] Endpoints `/api/auth/secure/*` disponibles en parallèle

### Semaine 5-6 : Migration données

- [ ] Backup complet DB
- [ ] Exécution script migration (staging)
- [ ] Validation données migrées
- [ ] Rollback plan prêt

### Semaine 7-8 : Refactoring code

- [ ] Migration `StaffController` → `StaffMembershipController`
- [ ] Migration `StaffService` → `StaffMembershipService`
- [ ] Mise à jour guards dans tous les modules
- [ ] Mise à jour tests unitaires

### Semaine 9-10 : Dépréciation

- [ ] Marquer anciens endpoints comme `@Deprecated()`
- [ ] Documentation migration pour équipe
- [ ] Support technique pour questions

### Semaine 11+ : Nettoyage

- [ ] Suppression ancienne entité `Staff` (après validation complète)
- [ ] Suppression anciens services/guards
- [ ] Nettoyage migrations SQL

---

## 📚 RÉFÉRENCES

- `ARCHITECTURE_PRODUCTION_VALIDEE.md` : Architecture cible complète
- `ARCHITECTURE_CRITIQUE_STAFF_MULTI_TENANT.md` : Justification du nouveau modèle
- Entités TypeORM : `identity.entity.ts`, `auth-account.entity.ts`, `staff-membership.entity.ts`
