# 🛠️ IMPLÉMENTATION - SÉPARATION IDENTITÉ / RÔLE INTERNE

**Date:** 21/01/2026  
**Basé sur:** ANALYSE_ARCHITECTURE_STAFF.md

---

## 📋 MODIFICATIONS À EFFECTUER

### 1. Enrichissement de l'entité `Identity`

### 2. Modification de l'interface `AuthStep1Result`

### 3. Modification de `AuthSecureService.login()`

### 4. Migration DB

### 5. DTOs et validation

---

## 1. ENRICHISSEMENT ENTITÉ `Identity`

### 1.1 Ajout des champs manquants

```typescript
// src/auth/entities/identity.entity.ts

// ✅ AJOUTER ENUM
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

  // ✅ NOUVEAU: Profession de base
  @Column({
    type: 'enum',
    enum: StaffProfession,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  // ✅ NOUVEAU: Année diplôme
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

  // ✅ MODIFIÉ: Spécialités (array)
  @Column({
    type: 'simple-array',
    nullable: true,
  })
  @IsOptional()
  specialities?: string[];

  // ❌ À SUPPRIMER (après migration):
  // @Column({ name: 'speciality' })
  // speciality?: string;

  // ❌ À SUPPRIMER (après migration vers ProfessionalCredential):
  // @Column({ name: 'numero_ordre' })
  // numeroOrdre?: string;
}
```

---

## 2. MODIFICATION INTERFACE `AuthStep1Result`

```typescript
// src/auth/services/auth-secure.service.ts

/**
 * Résultat d'authentification étape 1
 */
export interface AuthStep1Result {
  tempToken: string;
  identity: IdentityInfo; // ✅ NOUVEAU: Identité complète
  availableStructures: StructureOption[];
  requiresStructureSelection: boolean;
  mfaRequired?: boolean;
  mfaQrCode?: string;
}

/**
 * ✅ NOUVEAU: Informations d'identité professionnelle
 */
export interface IdentityInfo {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  dateOfBirth?: Date;
  profession?: string;
  diplomaYear?: number;
  specialities?: string[];
  photoUrl?: string;
  verified: boolean;
  credentials: CredentialInfo[];
}

/**
 * ✅ NOUVEAU: Informations de credential
 */
export interface CredentialInfo {
  type: string;
  licenseNumber: string;
  numeroOrdre?: string;
  country: string;
  specialization?: string;
  validFrom: Date;
  validTo?: Date;
  status: string;
  verified: boolean;
}
```

---

## 3. MODIFICATION `AuthSecureService.login()`

```typescript
// src/auth/services/auth-secure.service.ts

async login(loginData: LoginData): Promise<AuthStep1Result> {
  // ... code existant jusqu'à la ligne 293 ...

  // 7. Obtenir structures disponibles
  const availableStructures = await this.getAvailableStructures(
    authAccount.identity,
  );

  if (availableStructures.length === 0) {
    await this.auditFailedLogin(email, 'NO_ACTIVE_MEMBERSHIPS', clientInfo);
    throw new UnauthorizedException('Aucune structure active trouvée');
  }

  // ✅ NOUVEAU: Construire l'identité complète
  const identityInfo = await this.buildIdentityInfo(authAccount.identity);

  // 9. Générer token temporaire
  const tempToken = this.generateTempToken(authAccount.identity.id);

  // 10. Audit login réussi
  await this.auditSuccessfulLogin(authAccount, clientInfo);

  this.logger.log(
    `Login successful for identity ${authAccount.identity.id}, ${availableStructures.length} structures available`,
  );

  return {
    tempToken,
    identity: identityInfo, // ✅ NOUVEAU: Retourner l'identité
    availableStructures,
    requiresStructureSelection: true,
  };
}

/**
 * ✅ NOUVEAU: Construire les informations d'identité
 */
private async buildIdentityInfo(identity: Identity): Promise<IdentityInfo> {
  // Charger les credentials avec relations
  const identityWithCredentials = await this.identityRepository.findOne({
    where: { id: identity.id },
    relations: ['credentials'],
  });

  return {
    id: identity.id,
    fullName: identity.fullName,
    email: identity.email,
    phone: identity.phone,
    dateOfBirth: identity.dateOfBirth,
    profession: identity.profession,
    diplomaYear: identity.diplomaYear,
    specialities: identity.specialities || [],
    photoUrl: identity.photoUrl,
    verified: identity.verified,
    credentials: (identityWithCredentials?.credentials || []).map(cred => ({
      type: cred.type,
      licenseNumber: cred.licenseNumber,
      numeroOrdre: cred.numeroOrdre,
      country: cred.country,
      specialization: cred.specialization,
      validFrom: cred.validFrom,
      validTo: cred.validTo,
      status: cred.status,
      verified: cred.verified,
    })),
  };
}
```

---

## 4. MIGRATION DB

```typescript
// src/migrations/1737500000000-EnrichIdentityWithProfession.ts

import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class EnrichIdentityWithProfession1737500000000 implements MigrationInterface {
  name = 'EnrichIdentityWithProfession1737500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajouter dateOfBirth
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'date_of_birth',
      type: 'date',
      isNullable: true,
    }));

    // 2. Créer type enum pour profession
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "staff_profession_enum" AS ENUM(
          'MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 3. Ajouter profession
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'profession',
      type: 'enum',
      enum: ['MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'],
      isNullable: true,
    }));

    // 4. Ajouter diplomaYear
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'diploma_year',
      type: 'integer',
      isNullable: true,
    }));

    // 5. Ajouter specialities (array)
    await queryRunner.addColumn('identity', new TableColumn({
      name: 'specialities',
      type: 'text',
      isNullable: true,
      isArray: true,
    }));

    // 6. Migrer speciality → specialities
    await queryRunner.query(`
      UPDATE identity 
      SET specialities = ARRAY[speciality] 
      WHERE speciality IS NOT NULL AND speciality != '';
    `);

    // 7. Ajouter numeroOrdre dans ProfessionalCredential
    await queryRunner.addColumn('professional_credential', new TableColumn({
      name: 'numero_ordre',
      type: 'varchar',
      length: '100',
      isNullable: true,
    }));

    // 8. Migrer numeroOrdre depuis Identity vers ProfessionalCredential
    await queryRunner.query(`
      UPDATE professional_credential pc
      SET numero_ordre = i.numero_ordre
      FROM identity i
      WHERE pc.identity_id = i.id 
        AND i.numero_ordre IS NOT NULL
        AND i.numero_ordre != ''
        AND pc.type IN ('MEDICAL', 'NURSING', 'PHARMACY')
        AND pc.numero_ordre IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback
    await queryRunner.dropColumn('identity', 'specialities');
    await queryRunner.dropColumn('identity', 'diploma_year');
    await queryRunner.dropColumn('identity', 'profession');
    await queryRunner.dropColumn('identity', 'date_of_birth');
    await queryRunner.dropColumn('professional_credential', 'numero_ordre');
    await queryRunner.query(`DROP TYPE IF EXISTS "staff_profession_enum";`);
  }
}
```

---

## 5. DTOs ET VALIDATION

### 5.1 DTO pour création Identity

```typescript
// src/auth/dto/create-identity.dto.ts

import { IsEnum, IsOptional, IsDateString, IsNumber, Min, Max, IsArray } from 'class-validator';
import { StaffProfession } from '../entities/identity.entity';

export class CreateIdentityDto {
  @IsOptional()
  @IsDateString({}, { message: 'Date de naissance invalide' })
  dateOfBirth?: Date;

  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  @IsOptional()
  @IsNumber()
  @Min(1950)
  @Max(new Date().getFullYear())
  diplomaYear?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specialities?: string[];
}
```

---

## 6. EXEMPLE DE RÉPONSE API

### 6.1 Étape 1: Login

```json
POST /api/auth/unified-login
{
  "email": "dr.martin@example.com",
  "password": "SecurePassword123!"
}

Response 200:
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
    "photoUrl": "https://cdn.appmed.com/photos/dr-martin.jpg",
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
    }
  ],
  "requiresStructureSelection": true
}
```

---

## 7. CHECKLIST D'IMPLÉMENTATION

- [ ] 1. Ajouter enum `StaffProfession` dans `Identity`
- [ ] 2. Ajouter champs `dateOfBirth`, `profession`, `diplomaYear`, `specialities[]` dans `Identity`
- [ ] 3. Créer migration DB
- [ ] 4. Modifier interface `AuthStep1Result` pour inclure `identity`
- [ ] 5. Créer méthode `buildIdentityInfo()` dans `AuthSecureService`
- [ ] 6. Modifier `login()` pour retourner l'identité complète
- [ ] 7. Mettre à jour DTOs
- [ ] 8. Tester le workflow complet
- [ ] 9. Mettre à jour documentation Swagger
- [ ] 10. Mettre à jour les tests unitaires

---

**Statut:** ✅ READY FOR IMPLEMENTATION  
**Priorité:** HAUTE  
**Estimation:** 2-3 heures de développement
