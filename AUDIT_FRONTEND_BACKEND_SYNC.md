# 🔍 AUDIT COMPLET - Discordances Frontend/Backend

**Date**: 27 Feb 2026  
**Status**: ⚠️ CRITIQUES TROUVÉES

---

## 📊 RÉSUMÉ EXÉCUTIF

| Issue | Sévérité | Backend | Frontend | Impact |
|-------|----------|---------|----------|--------|
| Step 1 DTO manquant | 🔴 CRITIQUE | ❌ No DTO | ✅ Envoi données | Endpoint accepte n'importe quoi |
| Champ `postnom` | 🔴 CRITIQUE | ✅ Requis | ❌ Absent | Data inomplète |
| Champ `fullName` Step 3 | 🔴 CRITIQUE | ❌ Rejeté | ✅ Envoyé | Erreur validation |
| `telephone` pas requis backend | 🟡 MAJOR | ❌ Non utilisé | ✅ Collecté | Données orphelines |
| `profession` pas requis Step 1 | 🟡 MAJOR | ❌ Non utilisé | ✅ Collecté | Données orphelines |
| Controller n'extrait pas nom fields | 🔴 CRITIQUE | ❌ Non passé | ✅ Envoyé | Champs perdus |

---

## 🔧 DÉTAILS PAR LAYER

### 1️⃣ BACKEND: staff.controller.ts (ligne 1105)

#### Problème 1: Controller n'extrait pas les champs de nom
```typescript
// ❌ ACTUELLEMENT
async verifyInvitation(
  @Body() dto: any,  // ⚠️ ANY - pas de validation!
  @GetMembership() membership: StaffMembership,
) {
  const { email, roles, departmentId } = dto;  // ❌ PAS prenom, nom, postnom

  await this.pendingInvitationService.initiateVerification({
    email,
    structureId: membership.structureId,
    departmentId,
    roles: roles || ['INFIRMIER_SIMPLE'],
    invitedBy: membership.id.toString(),
    // ❌ MANQUE: prenom, nom, postnom
  });
}
```

#### Problème 2: Pas de DTO pour l'invitation Step 1
```
existing DTOs:
- VerifyInvitationDto → C'est Step 2 (verify email + consent RGPD)
- AcceptVerifiedInvitationDto → C'est Step 3 (password creation)
- ❌ MANQUE: InitiateInvitationDto pour Step 1 (create invitation)
```

---

### 2️⃣ BACKEND: pending-invitation.service.ts (ligne 275)

#### Requiert (correctement):
```typescript
async initiateVerification(dto: {
  email: string;              // ✅
  structureId: string;        // ✅
  departmentId?: number;      // ✅
  roles: StaffRole[];         // ✅
  invitedBy: string;          // ✅
  prenom: string;             // ✅ REQUIRED
  nom: string;                // ✅ REQUIRED
  postnom?: string;           // ✅ OPTIONAL
})
```

Mais le controller ne passe pas `prenom`, `nom`, `postnom`!

---

### 3️⃣ BACKEND: verify-invitation.dto.ts

#### Problème: DTO nommage confus
```typescript
// Actuellement: VerifyInvitationDto = Step 2 (verify email)
export class VerifyInvitationDto {
  verificationToken!: string;  // ← C'est une réponse de Step 1!
  acceptTerms!: boolean;
  consentGDPR!: boolean;
  phone?: string;
}

// Manque: InitiateInvitationDto pour Step 1
// Il faudrait:
export class InitiateInvitationDto {
  email!: string;              // ← Du Step 1!
  prenom!: string;             // ← Du Step 1!
  nom!: string;                // ← Du Step 1!
  postnom?: string;            // ← Du Step 1!
  roles!: StaffRole[];         // ← Du Step 1!
  departmentId?: number;       // ← Du Step 1!
  // PAS DE PASSWORD, PAS DE TERMS ICI!
}
```

---

### 4️⃣ FRONTEND: CreateStaffFormRGPD.tsx

#### Problème 1: Champ `postnom` absent
```tsx
// ❌ ACTUELLEMENT (FormState)
interface FormState {
  nom: string;             // ✅ Correct
  prenom: string;          // ✅ Correct
  email: string;           // ✅ Correct
  telephone: string;       // 🟡 Pas envoyé au backend Step 1
  profession?: StaffProfession;  // 🟡 Pas envoyé au backend Step 1
  speciality?: string;     // 🟡 Pas envoyé au backend Step 1
  numeroOrdre?: string;    // 🟡 Pas envoyé au backend Step 1
  positionTitle: string;   // 🟡 Pas envoyé au backend Step 1
  matricule: string;       // 🟡 Pas envoyé au backend Step 1
  departmentId?: string;   // ✅ Envoyé
  roles: StaffRole[];      // ✅ Envoyé
  // ❌ MANQUE: postnom!
}
```

#### Problème 2: Payload contient trop de champs non-requis
```typescript
// ❌ ACTUELLEMENT (handleSubmit ligne ~210)
const payload = {
  email: formData.email,                    // ✅
  nom: formData.nom,                        // ✅
  prenom: formData.prenom || undefined,     // ✅
  telephone: formData.telephone,            // ❌ Pas requis Step 1
  profession: formData.profession,          // ❌ Pas requis Step 1
  speciality: formData.speciality,          // ❌ Pas requis Step 1
  numeroOrdre: formData.numeroOrdre,        // ❌ Pas requis Step 1
  positionTitle: formData.positionTitle,    // ❌ Pas requis Step 1
  matricule: formData.matricule,            // ❌ Pas requis Step 1
  departmentId: formData.departmentId ? parseInt(...) : undefined,  // ✅
  roles: formData.roles,                    // ✅
  // ❌ MANQUE: postnom
};
```

---

### 5️⃣ FRONTEND: StaffInvitationManager.tsx (ligne 143)

#### Problème: Envoie `fullName` qui n'existe plus (CORRECTION #2)
```typescript
// ❌ ACTUELLEMENT (Step 3)
await acceptVerifiedInvitation({
  token: token.trim(),
  password: password,
  acceptTerms: true,
  fullName: fullName || undefined,  // ❌ ERREUR! Champ rejeté par backend
}).unwrap();

// ✅ ATTENDU (après CORRECTION #2)
await acceptVerifiedInvitation({
  token: token.trim(),
  password: password,
  // ❌ NO fullName! Backend utilise prenom/nom/postnom du Step 1
}).unwrap();
```

---

## 🧪 WORKFLOW RÉEL vs ATTENDU

### WORKFLOW RÉEL (CASSÉ)
```
Step 1: Admin Form
├─ Collecte: nom, prenom, email, telephone, profession, speciality, numeroOrdre, positionTitle, matricule, departmentId, roles
├─ Envoie: TOUS les champs
└─ Backend reçoit: email, roles, departmentId seulement (reste ignoré)
   └─ ❌ prenom, nom ignorés (pas extraits du DTO any)

Step 2: Email + Consent
├─ Utilisateur reçoit: email (uniquement "User" + "Staff" car prenom/nom mal remplis)
└─ Accepte consent

Step 3: Password Creation
├─ Frontend envoie: token, password, acceptTerms, fullName
└─ ❌ Backend rejette fullName (plus accepté après CORRECTION)
   └─ Erreur 400 Bad Request
```

### WORKFLOW ATTENDU (CORRECT)
```
Step 1: Admin Form
├─ Collecte: email, prenom, nom, postnom, roles, departmentId
├─ Envoie UNIQUEMENT: email, prenom, nom, postnom, roles, departmentId
└─ Backend reçoit: Tous les champs avec DTO validé

Step 2: Email + Consent
├─ Utilisateur reçoit: email "Jean Martin" (corrects)
└─ Accepte consent

Step 3: Password Creation
├─ Frontend envoie: token, password
└─ Backend crée Identity avec prenom, nom, postnom du Step 1
   └─ ✅ Succès
```

---

## 🔧 CORRECTIONS REQUISES

### A) BACKEND - Créer InitiateInvitationDto

**File**: `src/staff/dto/initiate-invitation.dto.ts` (NEW)

```typescript
import { IsEmail, IsNotEmpty, IsString, IsOptional, IsArray, Length, Matches, IsNumber } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StaffRole } from '../staff.entity';

/**
 * DTO for initiating invitation (Step 1: Admin creates invitation)
 * Used in: POST /api/staff/verify-invitation
 * 
 * ✅ CORRECTION #1: Collecte les 3 champs de nom
 */
export class InitiateInvitationDto {
  @ApiProperty({
    description: 'Email du staff à inviter',
    example: 'jean.martin@hopital.be'
  })
  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Prénom du staff (Belgian naming)',
    example: 'Jean'
  })
  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, { message: 'Invalid characters' })
  prenom!: string;

  @ApiProperty({
    description: 'Nom du staff (Belgian naming)',
    example: 'Martin'
  })
  @IsNotEmpty()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, { message: 'Invalid characters' })
  nom!: string;

  @ApiPropertyOptional({
    description: 'Postnom du staff (optional, Belgian naming)',
    example: 'Paul'
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]*$/, { message: 'Invalid characters' })
  postnom?: string;

  @ApiProperty({
    description: 'Rôles à assigner',
    example: ['MEDECIN_SIMPLE']
  })
  @IsNotEmpty()
  @IsArray()
  roles!: StaffRole[];

  @ApiPropertyOptional({
    description: 'Department ID (optional)',
    example: 1
  })
  @IsOptional()
  @IsNumber()
  departmentId?: number;
}
```

### B) BACKEND - Modifier staff.controller.ts

**Change**: Use InitiateInvitationDto instead of `any`

```typescript
@Post('verify-invitation')
async verifyInvitation(
  @Body() dto: InitiateInvitationDto,  // ✅ Validé avec DTO
  @GetMembership() membership: StaffMembership,
) {
  const result = await this.pendingInvitationService.initiateVerification({
    email: dto.email,
    prenom: dto.prenom,      // ✅ NOW PASSED
    nom: dto.nom,            // ✅ NOW PASSED
    postnom: dto.postnom,    // ✅ NOW PASSED
    structureId: membership.structureId,
    departmentId: dto.departmentId,
    roles: dto.roles || ['INFIRMIER_SIMPLE'],
    invitedBy: membership.id.toString(),
  });

  return {
    data: {
      verificationToken: result.verificationToken,
      message: result.message,
      expiresIn: 24 * 60 * 60,
    },
  };
}
```

### C) FRONTEND - Modifier CreateStaffFormRGPD.tsx

**Change 1**: Add `postnom` to FormState
```tsx
interface FormState {
  nom: string;
  prenom: string;
  postnom?: string;           // ✅ NEW
  email: string;
  roles: StaffRole[];
  departmentId: string;
  // ❌ REMOVE: telephone, profession, speciality, numeroOrdre, positionTitle, matricule
}
```

**Change 2**: Update form inputs to only collect Step 1 data

**Change 3**: Simplify payload in handleSubmit
```typescript
const payload = {
  email: formData.email,
  prenom: formData.prenom,
  nom: formData.nom,
  postnom: formData.postnom || undefined,
  roles: formData.roles,
  departmentId: formData.departmentId ? parseInt(...) : undefined,
};
```

### D) FRONTEND - Modify StaffInvitationManager.tsx

**Change**: Remove `fullName` field for Step 3

```typescript
const result = await acceptVerifiedInvitation({
  token: token.trim(),
  password: password,
  // ❌ REMOVE fullName - uses prenom/nom/postnom from Step 1
}).unwrap();
```

---

## 📋 VALIDATION CHECKLIST

- [ ] InitiateInvitationDto created with proper validation
- [ ] staff.controller.ts uses InitiateInvitationDto + extracts name fields
- [ ] CreateStaffFormRGPD.tsx simplified (only Step 1 data)
- [ ] CreateStaffFormRGPD.tsx adds postnom field
- [ ] StaffInvitationManager.tsx removes fullName parameter
- [ ] All TypeScript types updated
- [ ] Test: POST /staff/verify-invitation 
- [ ] Test: Complete 3-step workflow

---

**Status**: Ready for implementation  
**Priority**: 🔴 CRITICAL - Frontend/Backend mismatch causes user-facing errors
