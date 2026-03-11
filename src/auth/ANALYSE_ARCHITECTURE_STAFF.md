# 🏥 ANALYSE ARCHITECTURE STAFF - SÉPARATION IDENTITÉ / RÔLE INTERNE

**Date:** 21/01/2026  
**Contexte:** Application AppMed - Gestion médicale multi-établissements  
**Objectif:** Séparer clairement l'identité professionnelle globale du Staff et son rôle interne contextuel par structure

---

## 📋 TABLE DES MATIÈRES

1. [Analyse de l'existant](#1-analyse-de-lexistant)
2. [Problèmes identifiés](#2-problèmes-identifiés)
3. [Solution proposée](#3-solution-proposée)
4. [Schéma de données (ERD)](#4-schéma-de-données-erd)
5. [Modifications d'entités](#5-modifications-dentités)
6. [Workflow d'authentification](#6-workflow-dauthentification)
7. [Guards & Décorateurs](#7-guards--décorateurs)
8. [Migration DB](#8-migration-db)
9. [Verdict final](#9-verdict-final)

---

## 1. ANALYSE DE L'EXISTANT

### 1.1 Entités actuelles

#### ✅ `Identity` (Bien conçu)
- **Portée:** Globale (cross-structures)
- **Données:** fullName, phone, email, photoUrl
- **Problème:** `speciality` et `numeroOrdre` sont globaux mais peuvent varier par structure

#### ✅ `ProfessionalCredential` (Bien conçu)
- **Portée:** Globale
- **Données:** Licences, diplômes, certifications
- **Note:** Supporte déjà multi-pays/autorités

#### ✅ `StaffMembership` (Bien conçu)
- **Portée:** Par structure
- **Données:** structureId, departmentId, matricule, positionTitle
- **Note:** Métadonnées contextuelles correctes

#### ✅ `MembershipRole` (Bien conçu)
- **Portée:** Par membership (donc par structure)
- **Données:** role (enum StaffRole), scope, departmentId
- **Note:** Rôles internes correctement séparés

### 1.2 Workflow actuel

```
1. unified-login(email, password)
   ↓
2. AuthSecureService.login()
   - Vérifie AuthAccount
   - Retourne tempToken + availableStructures
   ↓
3. select-structure(tempToken, membershipId)
   - Génère JWT contextualisé avec membershipId
```

**Problème:** L'identité professionnelle n'est pas affichée/validée AVANT le choix de structure.

---

## 2. PROBLÈMES IDENTIFIÉS

### 🚨 Problème #1: Mélange identité / contexte structure

**Symptôme:**
- `Identity.speciality` est global mais un staff peut être "Neurochirurgien" dans un hôpital et "Chirurgien général" dans un autre
- `Identity.numeroOrdre` est unique global mais un staff peut avoir plusieurs numéros selon les pays/structures

**Impact:**
- Conflits lors de la migration
- Données incorrectes
- Non conforme SIH (un staff = une identité professionnelle unique)

### 🚨 Problème #2: Informations professionnelles manquantes

**Manque:**
- Date de naissance
- Année d'obtention du diplôme
- Profession de base (Médecin, Infirmier, Pharmacien, etc.) - distincte du rôle interne

**Impact:**
- Impossible d'afficher l'identité complète avant choix de structure
- Validation professionnelle incomplète

### 🚨 Problème #3: Workflow ne montre pas l'identité avant structure

**Symptôme:**
- Le workflow retourne directement `availableStructures` sans afficher l'identité
- L'utilisateur choisit une structure sans voir qui il est

**Impact:**
- UX incorrecte
- Risque de choisir la mauvaise structure
- Non conforme aux exigences métier

### 🚨 Problème #4: Confusion profession / rôle interne

**Symptôme:**
- La profession de base (Médecin, Infirmier) n'est pas clairement séparée du rôle interne (Médecin directeur, Infirmier chef)
- `MembershipRole.role` mélange profession et fonction

**Impact:**
- Logique métier incorrecte
- Difficulté à gérer les permissions
- Non conforme DDD

---

## 3. SOLUTION PROPOSÉE

### 3.1 Principes de séparation

```
┌─────────────────────────────────────────────────────────┐
│ IDENTITÉ PROFESSIONNELLE (GLOBALE)                      │
│ - Qui je suis                                           │
│ - Indépendant des structures                            │
│ - Unique et vérifiée                                    │
└─────────────────────────────────────────────────────────┘
                    │
                    │ 1:N
                    ▼
┌─────────────────────────────────────────────────────────┐
│ MEMBERSHIP (PAR STRUCTURE)                              │
│ - Dans quelle structure je travaille                    │
│ - Métadonnées contextuelles (matricule, position)      │
└─────────────────────────────────────────────────────────┘
                    │
                    │ 1:N
                    ▼
┌─────────────────────────────────────────────────────────┐
│ RÔLE INTERNE (CONTEXTUEL)                               │
│ - Ce que je fais dans cette structure                   │
│ - Permissions dépendantes                               │
└─────────────────────────────────────────────────────────┘
```

### 3.2 Enrichissement de `Identity`

**Ajouts nécessaires:**
- `dateOfBirth` (Date)
- `profession` (enum: MEDECIN, INFIRMIER, PHARMACIEN, TECHNICIEN, ADMINISTRATIF)
- `diplomaYear` (number)
- `specialities` (array) - Supporte plusieurs spécialités

**Déplacements:**
- `speciality` → `specialities[]` (array de spécialités)
- `numeroOrdre` → Déplacer vers `ProfessionalCredential` (un staff peut avoir plusieurs numéros)

### 3.3 Nouveau workflow

```
ÉTAPE 1: Login (email + password)
  ↓
  Retourne:
  - tempToken
  - identity: {
      fullName, profession, specialities, credentials, ...
    }
  - availableStructures: [...]
  
ÉTAPE 2: Affichage identité (frontend)
  - Affiche l'identité professionnelle
  - Valide les credentials
  - Montre les structures disponibles
  
ÉTAPE 3: Sélection structure
  - Utilisateur choisit une structure
  - select-structure(tempToken, membershipId)
  ↓
  Retourne:
  - accessToken (avec membershipId)
  - refreshToken
  - membership: { structureId, roles: [...] }
```

---

## 4. SCHÉMA DE DONNÉES (ERD)

```
┌─────────────────────────────────────────────────────────────┐
│ IDENTITY (Identité professionnelle globale)                 │
├─────────────────────────────────────────────────────────────┤
│ id: UUID (PK)                                               │
│ email: VARCHAR(255) UNIQUE                                  │
│ fullName: VARCHAR(200)                                       │
│ phone: VARCHAR(20)                                          │
│ dateOfBirth: DATE                                           │
│ profession: ENUM(MEDECIN, INFIRMIER, PHARMACIEN, ...)      │
│ diplomaYear: INTEGER                                         │
│ specialities: TEXT[] (array de spécialités)                │
│ photoUrl: VARCHAR(255)                                      │
│ verified: BOOLEAN                                           │
│ ...                                                          │
└─────────────────────────────────────────────────────────────┘
                    │
                    │ 1:1
                    ▼
┌─────────────────────────────────────────────────────────────┐
│ AUTH_ACCOUNT (Authentification)                             │
├─────────────────────────────────────────────────────────────┤
│ id: UUID (PK)                                               │
│ email: VARCHAR(255) UNIQUE                                   │
│ passwordHash: VARCHAR(255)                                   │
│ identityId: UUID (FK → Identity)                            │
│ ...                                                          │
└─────────────────────────────────────────────────────────────┘
                    │
                    │ 1:N
                    ▼
┌─────────────────────────────────────────────────────────────┐
│ PROFESSIONAL_CREDENTIAL (Licences/Certifications)          │
├─────────────────────────────────────────────────────────────┤
│ id: UUID (PK)                                               │
│ identityId: UUID (FK → Identity)                             │
│ type: ENUM(MEDICAL, NURSING, PHARMACY, ...)                 │
│ licenseNumber: VARCHAR(100)  ← Numéro d'ordre ici            │
│ country: VARCHAR(3)                                          │
│ specialization: VARCHAR(200)  ← Spécialité contextuelle    │
│ validFrom: DATE                                              │
│ validTo: DATE                                                │
│ ...                                                          │
└─────────────────────────────────────────────────────────────┘
                    │
                    │ 1:N
                    ▼
┌─────────────────────────────────────────────────────────────┐
│ STAFF_MEMBERSHIP (Appartenance à une structure)             │
├─────────────────────────────────────────────────────────────┤
│ id: UUID (PK)                                               │
│ identityId: UUID (FK → Identity)                             │
│ structureId: UUID (FK → User/Structure)                     │
│ departmentId: UUID (FK → Department)                        │
│ matricule: VARCHAR(100)  ← Contextuel                       │
│ positionTitle: VARCHAR(150)  ← Contextuel                   │
│ status: ENUM(ACTIVE, SUSPENDED, ...)                        │
│ startDate: DATE                                              │
│ endDate: DATE                                                │
│ ...                                                          │
└─────────────────────────────────────────────────────────────┘
                    │
                    │ 1:N
                    ▼
┌─────────────────────────────────────────────────────────────┐
│ MEMBERSHIP_ROLE (Rôle interne dans la structure)            │
├─────────────────────────────────────────────────────────────┤
│ id: UUID (PK)                                               │
│ membershipId: UUID (FK → StaffMembership)                   │
│ role: ENUM(ADMIN_HOPITAL, MEDECIN_DIRECTEUR, ...)           │
│ scope: ENUM(GLOBAL, DEPARTMENT, ...)                        │
│ departmentId: UUID (si scope=DEPARTMENT)                    │
│ validFrom: TIMESTAMP                                         │
│ validTo: TIMESTAMP                                           │
│ ...                                                          │
└─────────────────────────────────────────────────────────────┘
```

### 4.1 Relations clés

- `Identity` 1:1 `AuthAccount` (authentification unique)
- `Identity` 1:N `ProfessionalCredential` (plusieurs credentials possibles)
- `Identity` 1:N `StaffMembership` (multi-structures)
- `StaffMembership` 1:N `MembershipRole` (plusieurs rôles par structure)

---

## 5. MODIFICATIONS D'ENTITÉS

### 5.1 Enrichissement de `Identity`

```typescript
// src/auth/entities/identity.entity.ts

export enum StaffProfession {
  MEDECIN = 'MEDECIN',
  INFIRMIER = 'INFIRMIER',
  PHARMACIEN = 'PHARMACIEN',
  TECHNICIEN = 'TECHNICIEN',
  ADMINISTRATIF = 'ADMINISTRATIF',
}

@Entity('identity')
export class Identity {
  // ... champs existants ...

  // ✅ NOUVEAU: Date de naissance
  @Column({
    type: 'date',
    nullable: true,
    name: 'date_of_birth',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de naissance invalide' })
  dateOfBirth?: Date;

  // ✅ NOUVEAU: Profession de base (distincte du rôle interne)
  @Column({
    type: 'enum',
    enum: StaffProfession,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  // ✅ NOUVEAU: Année d'obtention du diplôme
  @Column({
    type: 'integer',
    nullable: true,
    name: 'diploma_year',
  })
  @IsOptional()
  @IsNumber()
  @Min(1950)
  @Max(new Date().getFullYear())
  diplomaYear?: number;

  // ✅ MODIFIÉ: Spécialités (array au lieu d'une seule)
  @Column({
    type: 'simple-array',
    nullable: true,
  })
  @IsOptional()
  specialities?: string[]; // ['Neurochirurgie', 'Chirurgie générale']

  // ❌ SUPPRIMÉ: speciality (remplacé par specialities[])
  // ❌ SUPPRIMÉ: numeroOrdre (déplacé vers ProfessionalCredential)

  // ... reste identique ...
}
```

### 5.2 Enrichissement de `ProfessionalCredential`

```typescript
// src/auth/entities/professional-credential.entity.ts

@Entity('professional_credential')
export class ProfessionalCredential {
  // ... champs existants ...

  // ✅ MODIFIÉ: licenseNumber peut être le numeroOrdre
  // ✅ MODIFIÉ: specialization peut varier selon le credential
  // (déjà présent dans l'entité actuelle)

  // ✅ NOUVEAU: Lier explicitement au numeroOrdre si applicable
  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'numero_ordre',
  })
  @IsOptional()
  numeroOrdre?: string; // Numéro d'ordre professionnel (ex: RPPS, ADELI)
}
```

### 5.3 `StaffMembership` (pas de changement majeur)

L'entité est déjà bien conçue. Les métadonnées contextuelles (matricule, positionTitle) sont correctement séparées.

### 5.4 `MembershipRole` (pas de changement majeur)

L'entité est déjà bien conçue. Les rôles internes sont correctement séparés.

---

## 6. WORKFLOW D'AUTHENTIFICATION

### 6.1 Étape 1: Login (email + password)

**Endpoint:** `POST /api/auth/unified-login`

**Request:**
```json
{
  "email": "dr.martin@example.com",
  "password": "SecurePassword123!"
}
```

**Response:**
```json
{
  "tempToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "identity": {
    "id": "926bac75-99cc-4352-af6b-bd8a6c0a9a04",
    "fullName": "Dr. Jean Martin",
    "email": "dr.martin@example.com",
    "phone": "+33123456789",
    "dateOfBirth": "1980-05-15",
    "profession": "MEDECIN",
    "diplomaYear": 2005,
    "specialities": ["Neurochirurgie", "Chirurgie générale"],
    "photoUrl": "https://...",
    "verified": true,
    "credentials": [
      {
        "type": "MEDICAL",
        "licenseNumber": "12345678901",
        "numeroOrdre": "RPPS-123456",
        "country": "FR",
        "specialization": "Neurochirurgie",
        "validFrom": "2005-06-01",
        "validTo": null,
        "status": "ACTIVE",
        "verified": true
      }
    ]
  },
  "availableStructures": [
    {
      "membershipId": "201cdd74-eaf6-4687-8e04-cde42148c0b4",
      "structureId": "002903f5-03be-4a1b-b406-5d9dfcdb4a43",
      "structureName": "Hôpital Central",
      "structureType": "HOSPITAL",
      "roles": ["MEDECIN_DIRECTEUR"],
      "departmentId": null,
      "departmentName": null
    },
    {
      "membershipId": "301cdd74-eaf6-4687-8e04-cde42148c0b5",
      "structureId": "102903f5-03be-4a1b-b406-5d9dfcdb4a44",
      "structureName": "Clinique Saint-Martin",
      "structureType": "CLINIC",
      "roles": ["MEDECIN_SIMPLE"],
      "departmentId": "dept-123",
      "departmentName": "Chirurgie"
    }
  ],
  "requiresStructureSelection": true
}
```

### 6.2 Étape 2: Affichage identité (Frontend)

Le frontend doit afficher:
1. **Identité professionnelle complète**
   - Nom complet
   - Profession
   - Spécialités
   - Credentials vérifiés
   - Numéro d'ordre

2. **Structures disponibles**
   - Liste des structures avec rôles
   - Permet de choisir

### 6.3 Étape 3: Sélection structure

**Endpoint:** `POST /api/auth/select-structure`

**Request:**
```json
{
  "tempToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "membershipId": "201cdd74-eaf6-4687-8e04-cde42148c0b4"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": 3600,
  "identity": {
    "id": "926bac75-99cc-4352-af6b-bd8a6c0a9a04",
    "fullName": "Dr. Jean Martin",
    "profession": "MEDECIN",
    "specialities": ["Neurochirurgie", "Chirurgie générale"]
  },
  "membership": {
    "id": "201cdd74-eaf6-4687-8e04-cde42148c0b4",
    "structureId": "002903f5-03be-4a1b-b406-5d9dfcdb4a43",
    "structureName": "Hôpital Central",
    "roles": [
      {
        "role": "MEDECIN_DIRECTEUR",
        "scope": "GLOBAL",
        "validFrom": "2024-01-01T00:00:00Z",
        "validTo": null
      }
    ],
    "departmentId": null
  },
  "permissions": [
    "VIEW_ALL_PATIENTS",
    "MANAGE_MEDICAL_STAFF",
    "APPROVE_TREATMENTS",
    "ACCESS_STATISTICS",
    "BREAK_GLASS"
  ]
}
```

---

## 7. GUARDS & DÉCORATEURS

### 7.1 Guards existants (à conserver)

- `SecureAuthGuard` : Vérifie l'authentification
- `MembershipGuard` : Vérifie le membership actif
- `RoleBasedGuard` : Vérifie les rôles
- `DepartmentScopeGuard` : Vérifie l'accès département

### 7.2 Nouveaux décorateurs (optionnels)

```typescript
// src/auth/decorators/get-profession.decorator.ts
export const GetProfession = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): StaffProfession | undefined => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.identity?.profession;
  },
);

// src/auth/decorators/get-specialities.decorator.ts
export const GetSpecialities = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string[] => {
    const request = ctx.switchToHttp().getRequest();
    return request.user?.identity?.specialities || [];
  },
);
```

---

## 8. MIGRATION DB

### 8.1 Migration TypeORM

```typescript
// src/migrations/XXXXXX-EnrichIdentityWithProfession.ts

import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class EnrichIdentityWithProfession1234567890 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajouter dateOfBirth
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'date_of_birth',
      type: 'date',
      isNullable: true,
    }));

    // 2. Ajouter profession
    await queryRunner.query(`
      CREATE TYPE "staff_profession_enum" AS ENUM(
        'MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'
      );
    `);
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'profession',
      type: 'enum',
      enum: ['MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'],
      isNullable: true,
    }));

    // 3. Ajouter diplomaYear
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'diploma_year',
      type: 'integer',
      isNullable: true,
    }));

    // 4. Migrer speciality vers specialities (array)
    await queryRunner.query(`
      ALTER TABLE identity 
      ADD COLUMN specialities TEXT[];
    `);
    await queryRunner.query(`
      UPDATE identity 
      SET specialities = ARRAY[speciality] 
      WHERE speciality IS NOT NULL;
    `);

    // 5. Migrer numeroOrdre vers ProfessionalCredential
    await queryRunner.addColumn('professional_credential', new TableColumn({
      name: 'numero_ordre',
      type: 'varchar',
      length: '100',
      isNullable: true,
    }));
    await queryRunner.query(`
      UPDATE professional_credential pc
      SET numero_ordre = i.numero_ordre
      FROM identity i
      WHERE pc.identity_id = i.id 
        AND i.numero_ordre IS NOT NULL
        AND pc.type = 'MEDICAL';
    `);

    // 6. Supprimer anciennes colonnes (après migration)
    // await queryRunner.dropColumn('identity', 'speciality');
    // await queryRunner.dropColumn('identity', 'numero_ordre');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback...
  }
}
```

---

## 9. VERDICT FINAL

### ✅ POINTS FORTS DE L'ARCHITECTURE ACTUELLE

1. **Séparation Identity / Membership / Role** : Déjà bien conçue
2. **ProfessionalCredential** : Supporte multi-pays/autorités
3. **Workflow 2 étapes** : Déjà en place (login → select-structure)
4. **Guards & Décorateurs** : Système de permissions robuste

### ⚠️ AMÉLIORATIONS NÉCESSAIRES

1. **Enrichir Identity** avec profession, dateOfBirth, diplomaYear, specialities[]
2. **Déplacer numeroOrdre** vers ProfessionalCredential
3. **Modifier le workflow** pour retourner l'identité complète avant sélection structure
4. **Clarifier la distinction** profession (globale) vs rôle interne (contextuel)

### 🎯 RECOMMANDATIONS

**Priorité HAUTE:**
- ✅ Enrichir `Identity` avec les champs manquants
- ✅ Modifier `AuthSecureService.login()` pour retourner l'identité complète
- ✅ Migration DB pour les nouveaux champs

**Priorité MOYENNE:**
- ⚠️ Déplacer `numeroOrdre` vers `ProfessionalCredential` (peut attendre)
- ⚠️ Migrer `speciality` → `specialities[]` (peut attendre)

**Priorité BASSE:**
- 📝 Nouveaux décorateurs (amélioration UX)
- 📝 Documentation API Swagger

### ✅ READY FOR PROD & AUDIT

**Après implémentation des améliorations prioritaires:**
- ✅ Séparation claire identité / rôle
- ✅ Workflow conforme aux exigences métier
- ✅ Traçabilité complète (audit-ready)
- ✅ Conformité SIH
- ✅ Scalabilité (multi-structures)
- ✅ Sécurité (RBAC, guards)

---

## 📝 PROCHAINES ÉTAPES

1. Implémenter les enrichissements de `Identity`
2. Modifier `AuthSecureService.login()` pour retourner l'identité complète
3. Créer la migration DB
4. Mettre à jour les DTOs
5. Tester le workflow complet
6. Mettre à jour la documentation Swagger

---

**Document créé le:** 21/01/2026  
**Auteur:** Agent IA Expert Architecture  
**Statut:** ✅ READY FOR IMPLEMENTATION
