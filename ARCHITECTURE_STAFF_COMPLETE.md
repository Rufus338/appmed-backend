# 🏥 Architecture Staff Complete - User/Structure & Roles

## 📊 Vue d'ensemble - Deux Systèmes

AppMed fonctionne avec **DEUX systèmes parallèles**:
- 🔴 **LEGACY**: `User` (structure) + `Staff` (personnes) - À DÉPRECIER
- 🟢 **NOUVEAU SIH**: `Identity` (personnes) + `StaffMembership` (appartenance) + `MembershipRole` (rôles) - À UTILISER

---

## 1️⃣ SYSTÈME LEGACY (À DÉPRECIER) 🔴

### Architecture Legacy
```
User (Hôpital/Clinique/Structure)
├── id (PK numérique)
├── publicId (UUID)
├── username, email
├── legalName, registrationNumber
├── structureType (HOSPITAL, CLINIC, etc.)
├── legalForm (SARL, SA, ASSOCIATION, etc.)
├── address, phone, fax
├── directorName, directorEmail
└── OneToMany: Staff[]

Staff (Personnes travaillant dans User)
├── id (PK numérique)
├── publicId (UUID)
├── nom, prenom, email
├── password (hash)
├── role (MEDECIN, INFIRMIER, SECRETAIRE, etc.) ← LEGACY ENUM
├── positionTitle, matricule
├── departmentId, telephone
└── ManyToOne: User (la structure)
```

### Rôles Legacy (Enum ancien)
```typescript
enum StaffRole {
  MEDECIN = 'MEDECIN',
  MEDECIN_SIMPLE = 'MEDECIN_SIMPLE',
  SECRETAIRE = 'SECRETAIRE',
  INFIRMIER = 'INFIRMIER',
  LABO = 'LABO',
  PHARMACIEN = 'PHARMACIEN',
  ADMIN_LOCAL = 'ADMIN_LOCAL',
  ADMIN_GLOBAL = 'ADMIN_GLOBAL',
}
```

### Problèmes Legacy
- ❌ Un Staff = un rôle seulement (pas de hiérarchie)
- ❌ Pas de gestion temporelle des rôles
- ❌ Pas de scope/portée (département, temporaire, etc.)
- ❌ Pas de traçabilité des changements de rôle
- ❌ Pas de multi-structure (1 hôpital = 1 User, 1 Staff)
- ❌ Pas de conformité SIH/standards médicaux

### Fichiers Legacy
```
src/staff/
├── staff.entity.ts                          ← Entity legacy
├── staff.controller.ts
├── staff.service.ts
├── dto/create-staff.dto.ts                  ← DTO utilise legacy enum
```

---

## 2️⃣ SYSTÈME NOUVEAU SIH (À UTILISER) 🟢

### Architecture Nouvelle
```
Identity (Personne globale - UN SEUL par email)
├── id (PK UUID)
├── email (UNIQUE)
├── nom, prenom
├── téléphone
├── photoUrl
├── status (ACTIVE, SUSPENDED, etc.)
├── OneToMany: Memberships[]
└── └── OneToMany: Roles[]

StaffMembership (Appartenance à une structure)
├── id (PK UUID)
├── identityId → Identity
├── structureId → Structure
├── departmentId → Department (OPTIONAL)
├── matricule, positionTitle
├── status (ACTIVE, SUSPENDED, PENDING, TERMINATED)
├── startDate, endDate
├── OneToMany: MembershipRoles[]    ← Nouveau!
└── OneToMany: CareTeams[]

MembershipRole (Rôle + Portée + Temporalité) ← NOUVEAU!
├── id (PK UUID)
├── membershipId → StaffMembership
├── role (13 rôles SIH)
├── scope (GLOBAL, DEPARTMENT, TEMPORARY, PROJECT)
├── validFrom, validTo               ← Gestion temporelle
├── isRevoked, revokedBy, revokedAt  ← Traçabilité
└── assignedBy, assignedAt
```

### Rôles Nouveau SIH (13 rôles hiérarchisés)
```typescript
enum StaffRole {
  // Direction & Administration
  ADMIN_HOPITAL = 'ADMIN_HOPITAL',
  MEDECIN_DIRECTEUR = 'MEDECIN_DIRECTEUR',

  // Médecins (hiérarchie)
  MEDECIN_CHEF_SERVICE = 'MEDECIN_CHEF_SERVICE',      ← Chef de département
  MEDECIN_SUPERVISEUR = 'MEDECIN_SUPERVISEUR',        ← Senior/Responsable
  MEDECIN_SIMPLE = 'MEDECIN_SIMPLE',                  ← Professionnel standard
  MEDECIN_STAGIAIRE = 'MEDECIN_STAGIAIRE',            ← Stagiaire/Junior

  // Infirmiers (hiérarchie)
  INFIRMIER_CHEF = 'INFIRMIER_CHEF',                  ← Chef d'équipe
  INFIRMIER_SUPERVISEUR = 'INFIRMIER_SUPERVISEUR',    ← Senior
  INFIRMIER_SIMPLE = 'INFIRMIER_SIMPLE',              ← Standard
  INFIRMIER_STAGIAIRE = 'INFIRMIER_STAGIAIRE',        ← Stagiaire

  // Autres professionnels
  PHARMACIEN = 'PHARMACIEN',
  LABORANTIN = 'LABORANTIN',
  SECRETAIRE = 'SECRETAIRE',
}
```

### Avantages Nouveau Système
- ✅ Multi-structure (Identity peut avoir plusieurs Memberships)
- ✅ Rôles hiérarchisés (13 niveaux avec séniorité claire)
- ✅ Rôles temporels (validFrom/validTo auto-expiration)
- ✅ Rôles portée intelligente (Global, Département, Temporaire, Projet)
- ✅ Traçabilité complète (who assigned, when revoked, why)
- ✅ Conformité SIH/standards méditerranéens
- ✅ Multi-rôle mais UN SEUL actif à la fois (règle 409)

### Fichiers Nouveau Système
```
src/staff/entities/
├── staff-membership.entity.ts       ← Appartenance à structure
├── membership-role.entity.ts        ← Rôles avec portée/temporalité
└── care-team.entity.ts              ← Équipes de soin

src/staff/services/
├── invitation.service.ts            ← Invitations
├── legacy-compatibility.service.ts  ← Transition vers nouveau
└── staff-migration.service.ts       ← Migration data
```

---

## 3️⃣ RELATION: User (Structure) ↔ StaffMembership

### Vue Conceptuelle
```
┌─────────────────────────────────────────────────────────┐
│  User (Hôpital Central)                               │
│  - legalName: "Centre Hospitalier Central"             │
│  - structureType: HOSPITAL                             │
│  - registrationNumber: "HOS-2024-001"                 │
│  - address: "Avenue Principale, Kinshasa"             │
└──────────────────┬──────────────────────────────────────┘
                   │
         OneToMany  │  OneToMany
                   ↓
        ┌──────────────────────────────────────────┐
        │  StaffMembership (Dr. Martin à Central)  │
        ├──────────────────────────────────────────┤
        │ • identityId: uuid-martin               │
        │ • structureId: uuid-central             │
        │ • departmentId: 2 (Cardiologie)         │
        │ • matricule: MAT-2024-001               │
        │ • status: ACTIVE                        │
        │ • startDate: 2024-01-15                 │
        └──────────────────┬───────────────────────┘
                           │
            OneToMany      │      OneToMany
                           ↓
        ┌──────────────────────────────────────────┐
        │  MembershipRole (Dr. Martin's Role)      │
        ├──────────────────────────────────────────┤
        │ • role: MEDECIN_CHEF_SERVICE            │
        │ • scope: DEPARTMENT                     │
        │ • validFrom: 2024-01-15                 │
        │ • validTo: 2025-01-14                   │
        │ • isRevoked: false                      │
        │ • assignedBy: admin-uuid                │
        └──────────────────────────────────────────┘
```

### Migration Data: User → StaffMembership
```
Legacy Structure:
┌─────────────────────┐      ┌──────────────────┐
│ User (id: 1)        │      │ Staff (id: 5)    │
├─────────────────────┤      ├──────────────────┤
│ id: 1               │      │ id: 5            │
│ legalName: Central  │      │ nom: Martin      │
│ username: central1  │      │ email: m@h.com  │
│ password: hash...   │  ←─→ │ role: MEDECIN    │
│                     │  FK  │ user_id: 1       │
└─────────────────────┘      │ departmentId: 2  │
                             └──────────────────┘

         ↓↓↓ MIGRATION VERS NOUVEAU SYSTÈME ↓↓↓

New Structure:
┌──────────────────────────┐
│ Identity                 │
├──────────────────────────┤
│ id: uuid-martin          │
│ email: m@h.com           │
│ nom: Martin              │
│ createdBy: Staff(5)      │
└──────┬───────────────────┘
       │
       ↓
┌──────────────────────────────────────┐
│ StaffMembership                       │
├──────────────────────────────────────┤
│ id: uuid-membership-martin-central   │
│ identityId: uuid-martin              │
│ structureId: uuid-central (from User)│
│ departmentId: 2                      │
│ matricule: (from Staff.matricule)    │
│ status: ACTIVE                       │
│ startDate: 2024-01-15 (today)        │
│ createdBy: Staff(5).publicId         │
└──────┬───────────────────────────────┘
       │
       ↓
┌──────────────────────────────────────┐
│ MembershipRole                        │
├──────────────────────────────────────┤
│ id: uuid-role-martin-medecin         │
│ membershipId: uuid-membership-martin │
│ role: MEDECIN_SIMPLE (mapped)        │
│ scope: DEPARTMENT                    │
│ validFrom: 2024-01-15                │
│ validTo: null (no expiry)            │
│ assignedBy: Staff(5).publicId        │
└──────────────────────────────────────┘
```

---

## 4️⃣ FLOW: Créer un Staff Invitation

### Scénario: Admin veut inviter un médecin
```
ÉTAPE 1: Admin click "Invite Staff"
         └─ CreateStaffForm envoyé
            ├── nom: "Martin"
            ├── prenom: "Jean"
            ├── email: "j.martin@hopital.com"
            ├── role: "MEDECIN_CHEF_SERVICE"  ← NEW SIH ENUM
            ├── departmentId: 2
            └── telephone: "+243 123 456 789"

ÉTAPE 2: Backend validate CreateStaffDto
         ❌ PROBLEM: DTO valide LEGACY roles seulement!
            Rejet: "role must be one of: MEDECIN, SECRETAIRE..."

ÉTAPE 3a: [BUGUÉ] Si validation passe (pas possible avec dto legacy)
         └─ StaffService.createInvitation()
            ├─ Créer Identity(email, nom, prenom)
            ├─ Créer StaffMembership(identity, structure, dept)
            ├─ Créer MembershipRole(membership, MEDECIN_CHEF_SERVICE)
            ├─ Créer StaffInvitation(email, token)
            ├─ EmailService.sendStaffInvitationEmail()
            │  └─ Template: staff-invitation.hbs
            │     ├── inviteeName: "Jean Martin"
            │     ├── role: "Médecin Chef de Service"  (translated)
            │     ├── structureName: "Hôpital Central"
            │     └── acceptanceLink: /staff/accept/{{token}}
            └─ Return: {invitationId, email, ...}

ÉTAPE 4: Email envoyé à j.martin@hopital.com
         └─ Lien: /staff/accept/invitation/{{invitationId}}

ÉTAPE 5: Martin click lien, arrive à accept-invitation page
         └─ Frontend: POST /api/staff/accept-invitation
            ├─ invitationId: uuid
            └─ password: "SecurePass2024!"

ÉTAPE 6: Backend Backend.acceptInvitation()
         ├─ Vérifier invitation valide & non-expiée
         ├─ Identity.password = hash(password)
         ├─ Identity.status = ACTIVE
         ├─ StaffInvitation.acceptedAt = NOW
         ├─ EmailService.sendSuccessEmail()
         └─ Return: {identityId, accessToken, refreshToken}

ÉTAPE 7: Martin authentifié
         └─ Frontend: GET /api/staff/me
            ├─ Identity
            ├─ StaffMembership (structure, dept)
            └─ MembershipRole (role, scope, validity)
```

### Code Flow Existant (StaffService)
```typescript
// createInvitation() flow
async createInvitation(dto: CreateStaffDto) {
  // 1. Créer ou récupérer Identity
  let identity = await Identity.findOne({email: dto.email});
  if (!identity) {
    identity = new Identity({
      email: dto.email,
      nom: dto.nom,
      prenom: dto.prenom,
    });
  }

  // 2. Créer StaffMembership
  const membership = new StaffMembership({
    identityId: identity.id,
    structureId: this.structure.id,
    departmentId: dto.departmentId,
    matricule: dto.matricule,
  });

  // 3. Mapper rôle LEGACY → NOUVEAU SIH
  const newRole = this.mapLegacyRoleToNewRole(dto.role);
  // Exemple: MEDECIN → MEDECIN_SIMPLE

  // 4. Créer MembershipRole
  const membershipRole = new MembershipRole({
    membershipId: membership.id,
    role: newRole,
    scope: RoleScope.DEPARTMENT,
    validFrom: NOW,
  });

  // 5. Envoyer email invitation
  await this.emailService.sendStaffInvitationEmail({
    email: dto.email,
    inviteeName: `${dto.prenom} ${dto.nom}`,
    role: this.translateRoleForEmail(newRole),
    structureName: this.structure.legalName,
    departmentName: department.name,
    acceptanceLink: `${process.env.FRONTEND_URL}/staff/accept/${invitation.id}`,
    expirationDate: invitation.expiresAt,
  });

  return{...};
}
```

---

## 5️⃣ PROBLÈME ACTUEL: Enum Mismatch

### 🔴 Le Bug
```
Frontend envoie:
{
  "role": "MEDECIN_CHEF_SERVICE"  ← NEW SIH ENUM
}

Backend DTO validation:
@IsEnum(['MEDECIN', 'SECRETAIRE', 'INFIRMIER', 'LABO', 'PHARMACIEN', 'ADMIN_LOCAL'])
role: string;

Résultat:
400 Bad Request
{
  "property": "role",
  "constraints": {
    "isEnum": "Le rôle doit être l'un des suivants: MEDECIN, SECRETAIRE, INFIRMIER, LABO, PHARMACIEN, ADMIN_LOCAL"
  }
}
```

### 📍 Root Cause Location
```
File: src/staff/dto/create-staff.dto.ts
Line: ~71 (approx)

Current Code:
@IsEnum(['MEDECIN', 'SECRETAIRE', 'INFIRMIER', 'LABO', 'PHARMACIEN', 'ADMIN_LOCAL'])
role: string;

Problem:
✗ Ne valide que LEGACY roles
✗ Rejette NEW SIH roles
✗ MEDECIN_CHEF_SERVICE, MEDECIN_SIMPLE, etc. sont rejetés
```

### ✅ Solution Options

#### Option 1: Union Enum (RECOMMANDÉE)
```typescript
const LEGACY_ROLES = ['MEDECIN', 'SECRETAIRE', 'INFIRMIER', 'LABO', 'PHARMACIEN', 'ADMIN_LOCAL'];
const NEW_SIH_ROLES = [
  'MEDECIN_CHEF_SERVICE',
  'MEDECIN_SIMPLE',
  'MEDECIN_SUPERVISEUR',
  'MEDECIN_STAGIAIRE',
  'INFIRMIER_CHEF',
  'INFIRMIER_SUPERVISEUR',
  'INFIRMIER_SIMPLE',
  'INFIRMIER_STAGIAIRE',
  'PHARMACIEN',
  'LABORANTIN',
  'SECRETAIRE',
];

ALL_ROLES = [...LEGACY_ROLES, ...NEW_SIH_ROLES];

export class CreateStaffDto {
  @IsEnum(ALL_ROLES)
  role: string;  // Accepte LEGACY OU NEW
}
```

#### Option 2: String Validation (Alternative)
```typescript
export class CreateStaffDto {
  @IsString()
  @ValidateRole()  // Custom decorator
  role: string;
}

// Custom decorator validateur
@ValidateRole decorator {
  validate(value: string) {
    return this.isValidLegacyRole(value) || this.isValidSIHRole(value);
  }
}
```

#### Option 3: In-Service Validation (Fallback)
```typescript
export class CreateStaffDto {
  @IsString()
  role: string;  // N'importe quelle string
}

// Dans StaffService.createInvitation()
if (!isValidRole(dto.role)) {
  throw new BadRequestException(`Role invalide: ${dto.role}`);
}
```

---

## 6️⃣ Rôle Mapping (déjà implémenté)

### Legacy → New SIH
```typescript
// staff.service.ts: mapLegacyRoleToNewRole()
mapLegacyRoleToNewRole(legacyRole: string): string {
  const mapping = {
    'MEDECIN': 'MEDECIN_SIMPLE',
    'INFIRMIER': 'INFIRMIER_SIMPLE',
    'SECRETAIRE': 'SECRETAIRE',
    'PHARMACIEN': 'PHARMACIEN',
    'LABO': 'LABORANTIN',
    'ADMIN_LOCAL': 'ADMIN_HOPITAL',
    'ADMIN_GLOBAL': 'ADMIN_HOPITAL',
  };
  return mapping[legacyRole] || legacyRole;
}
```

### New SIH → Legacy
```typescript
// staff.service.ts: mapNewRoleToLegacyRole()
mapNewRoleToLegacyRole(newRole: string): string {
  const mapping = {
    'MEDECIN_CHEF_SERVICE': 'MEDECIN',
    'MEDECIN_SIMPLE': 'MEDECIN',
    'MEDECIN_SUPERVISEUR': 'MEDECIN',
    'MEDECIN_STAGIAIRE': 'MEDECIN',
    'INFIRMIER_CHEF': 'INFIRMIER',
    'INFIRMIER_SIMPLE': 'INFIRMIER',
    'INFIRMIER_SUPERVISEUR': 'INFIRMIER',
    'INFIRMIER_STAGIAIRE': 'INFIRMIER',
    'PHARMACIEN': 'PHARMACIEN',
    'LABORANTIN': 'LABO',
    'SECRETAIRE': 'SECRETAIRE',
    'ADMIN_HOPITAL': 'ADMIN_LOCAL',
  };
  return mapping[newRole] || newRole;
}
```

### Email Display Translation
```typescript
// staff.service.ts: translateRoleForEmail()
translateRoleForEmail(role: string): string {
  const translations = {
    'MEDECIN_CHEF_SERVICE': 'Médecin Chef de Service',
    'MEDECIN_SIMPLE': 'Médecin',
    'MEDECIN_SUPERVISEUR': 'Médecin Superviseur',
    'INFIRMIER_CHEF': 'Infirmier Chef',
    'INFIRMIER_SIMPLE': 'Infirmier',
    'PHARMACIEN': 'Pharmacien',
    'LABORANTIN': 'Laborantin',
    'SECRETAIRE': 'Secrétaire',
  };
  return translations[role] || role;
}
```

---

## 7️⃣ Système des Permissions & Scope

### Portée d'un Rôle (RoleScope)
```typescript
enum RoleScope {
  GLOBAL = 'GLOBAL'          // Accès à toute la structure
  DEPARTMENT = 'DEPARTMENT'  // Accès au département seulement
  TEMPORARY = 'TEMPORARY'    // Rôle temporaire (garde, rempl.)
  PROJECT = 'PROJECT'        // Rôle spécifique à un projet
}
```

### Exemple: Même rôle, différents scopes
```
Dr. Martin - Hôpital Central
├─ Role: MEDECIN_CHEF_SERVICE
├─ Scope: DEPARTMENT (Cardiologie)
├─ ValidFrom: 2024-01-15
├─ ValidTo: null
└─ Peut: Diriger Cardiologie, voir patients Cardiologie

Dr. Sophie - Service Mobile
├─ Role: MEDECIN_SIMPLE
├─ Scope: GLOBAL
├─ ValidFrom: 2024-02-01
├─ ValidTo: 2024-03-01 (Remplacement temporaire)
└─ Peut: Accéder tous départements, durée limitée

Infirmier Olivier - Garde
├─ Role: INFIRMIER_SIMPLE
├─ Scope: TEMPORARY
├─ ValidFrom: 2024-02-26 18:00
├─ ValidTo: 2024-02-27 06:00
└─ Peut: Accès complet pendant les 12h de garde
```

---

## ✅ RÉSUMÉ: Ce Qu'on Doit Corriger

| Item | Status | Action |
|------|--------|--------|
| **Database Schema** | ✅ DONE | departmentId: UUID → INTEGER |
| **Email System** | ✅ DONE | Template créée, EmailService intégrée |
| **DTO Validation** | ⚠️ BLOCKING | Accepter BOTH legacy + SIH enums |
| **Role Mapping** | ✅ READY | Méthodes existent dans StaffService |
| **Staff Flow** | ✅ READY | createInvitation() complet |
| **Accept Invitation** | ⏳ TODO | Frontend page + endpoint backend |
| **SMTP Config** | ⏳ TODO | .env configuration pour prod |
| **Frontend → Backend** | ✅ READY | Form envoyé, attend validation fix |

---

## 🎯 Next Steps (Ensemble)

1. **Corriger CreateStaffDto** pour accepter les deux enum systems
2. **Tester** avec role: "MEDECIN_CHEF_SERVICE"
3. **Valider** email d'invitation est envoyé
4. **Implémenter** accept-invitation endpoint
5. **Tester** flow complet: invite → email → accept → authenticated

Prêt à corriger avec toi! 🚀
