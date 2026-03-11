# 📋 RAPPORT D'ANALYSE: Réponse Login et Structures de Données Staff

**Date**: 1er Février 2026  
**Analysé**: Backend AppMed - Auth, Staff, Consultation, Hospitalization  
**Focus**: Comment les données staff sont retournées et utilisées dans les formulaires

---

## 1️⃣ RÉPONSE DE LOGIN - STRUCTURE COMPLÈTE

### 1.1 Endpoint de Login: `POST /auth/unified-login`

📁 [src/auth/auth.controller.ts](src/auth/auth.controller.ts#L103)

**Flux Login Unifié (User + Staff)**:

```typescript
// Si login échoue avec AuthSecureService (staff), on essaie AuthService (user)
// CRITÈRE: La présence de membershipId indique un Staff
```

### 1.2 Response DTO: `AuthResponseDto`

📁 [src/auth/dto/auth-response.dto.ts](src/auth/dto/auth-response.dto.ts)

```typescript
export class AuthResponseDto {
  accessToken!: string; // JWT Token (3600s)
  refreshToken!: string; // Refresh Token (7 jours)
  expiresIn!: number; // 3600 secondes
  user!: UserInfoDto; // Informations utilisateur
}

export class UserInfoDto {
  id!: number; // ID numérique
  email!: string;
  role!: string;
  type!: 'user' | 'staff'; // Identifie si c'est un User ou Staff
  staffId?: number; // ID du staff (si type=staff)
  staffRole?: string; // Rôle du staff (MEDECIN, INFIRMIER, etc.)
}
```

### ⚠️ PROBLÈME IDENTIFIÉ:

**Le DTO `UserInfoDto` ne contient PAS `membershipId` ni `staffMembershipId`**  
→ Les données de membership (UUID) ne sont pas retournées au frontend pour les staff!

---

## 2️⃣ RÉPONSE SÉCURISÉE POUR STAFF (Nouveau Système)

### 2.1 Service: `AuthSecureService.login()` - Étape 1

📁 [src/auth/services/auth-secure.service.ts](src/auth/services/auth-secure.service.ts#L370)

**Structure retournée - `AuthStep1Result`**:

```typescript
interface AuthStep1Result {
  tempToken: string; // Token temporaire (15 min)
  identity: IdentityInfo; // Identité professionnelle
  availableStructures: StructureOption[]; // Structures/hôpitaux disponibles
  requiresStructureSelection: boolean; // true = 2ème étape requise
  mfaRequired?: boolean;
  mfaQrCode?: string;
}

interface IdentityInfo {
  id: string; // UUID Identity
  fullName: string;
  email?: string;
  phone?: string;
  dateOfBirth?: Date;
  profession?: string;
  specialities?: string[];
  photoUrl?: string;
  verified: boolean;
  credentials: CredentialInfo[];
}

interface StructureOption {
  membershipId: string; // ✅ UUID du membership
  structureId: string; // UUID de la structure
  structureName: string; // Nom de l'hôpital
  roles: string[]; // [MEDECIN, INFIRMIER]
  departmentId?: string; // UUID du département
  departmentName?: string;
}
```

### 2.2 Service: `AuthSecureService.selectStructure()` - Étape 2

📁 [src/auth/services/auth-secure.service.ts](src/auth/services/auth-secure.service.ts#L429)

**Requête**:

```typescript
POST / auth / select - structure;
Body: {
  tempToken: string; // Reçu de l'étape 1
  membershipId: string; // UUID sélectionné par l'utilisateur
  clientInfo: ClientInfo;
}
```

**Réponse - `AuthResult`**:

```typescript
interface AuthResult {
  accessToken: string; // JWT avec membershipId
  refreshToken: string; // JWT avec membershipId
  expiresIn: number; // 3600 secondes
  identity: Identity; // Entité complète
  membership: StaffMembership; // Entité complète
  permissions: string[]; // Permissions effectives
}
```

---

## 3️⃣ STRUCTURE DU JWT POUR STAFF

### 3.1 Payload du Access Token (Staff)

📁 [src/auth/services/auth-secure.service.ts](src/auth/services/auth-secure.service.ts#L859)

```typescript
{
  // Identité
  sub: string;                 // UUID Identity (pour affichage/identification)
  type: 'staff';               // Type d'utilisateur

  // Membership contexte
  membershipId: string;        // ✅ UUID du membership (CLÉE)
  structureId: string;         // UUID de la structure
  departmentId?: string;       // UUID optionnel du département

  // Backend internal
  userId: number;              // ID numérique User (structure)

  // Sécurité
  roles: string[];             // ['MEDECIN', 'MEDECIN_CHEF_SERVICE']
  sessionId: string;           // Token binding
  deviceFingerprint: string;   // Token binding
  userAgentHash: string;       // Token binding
  ipAddressHash: string;       // Token binding

  // JWT métadata
  jti: string;                 // JWT ID unique
  iat: number;                 // Timestamp émission
  exp: number;                 // Timestamp expiration (iat + 3600)
}
```

### ✅ CLÉE CONCLUSION:

**Le JWT contient bien `membershipId` (string UUID)** pour identifier le contexte de membership.

---

## 4️⃣ COMMENT LES FORMULAIRES ENVOIENT staffMembershipId

### 4.1 Création Consultation

📁 [src/consultation/dto/create-consultation.dto.ts](src/consultation/dto/create-consultation.dto.ts)

```typescript
export class CreateConsultationDto {
  patientId!: number; // ID numérique du patient

  // ✅ NOUVEAU SYSTÈME: Membership UUID du médecin
  medecinMembershipId!: string; // UUID - REQUIS

  motifEtPlaintes?: string;
  histoireMaladie?: string;
  // ... autres champs
}
```

**Comment remplir depuis le JWT**:

```javascript
// Depuis le Frontend:
const token = localStorage.getItem('access_token');
const decoded = jwt_decode(token);
console.log(decoded.membershipId); // Utiliser directement comme medecinMembershipId
```

### 4.2 Création Hospitalisation

📁 [src/hospitalization/dto/create-hospitalization.dto.ts](src/hospitalization/dto/create-hospitalization.dto.ts)

```typescript
export class CreateHospitalizationDto {
  patientId!: number; // ID numérique
  originConsultationId?: number; // Optional

  // ✅ Membership UUID du médecin responsable
  responsibleDoctorMembershipId!: string; // UUID - REQUIS

  departmentId!: number; // ID du département (numérique)
  admissionReason!: string;
  admissionDate!: Date;
  // ... autres champs
}
```

### 4.3 Création Suivi d'Hospitalisation (Followup)

📁 [src/hospitalization/dto/create-followup.dto.ts](src/hospitalization/dto/create-followup.dto.ts)

```typescript
export class CreateFollowUpDto {
  hospitalizationId!: number; // ID numérique
  dateTime?: Date;
  type?: FollowUpType;
  notes!: string;

  // ⚠️ ATTENTION: Pas de staffMembershipId dans le DTO!
  // Doit être récupéré automatiquement du JWT dans le service

  // Constantes vitales
  temperature?: number;
  bloodPressure?: string;
  heartRate?: number;
  // ... autres champs
}
```

**Entity `HospitalizationFollowUp`**:
📁 [src/hospitalization/hospitalization-followup.entity.ts](src/hospitalization/hospitalization-followup.entity.ts)

```typescript
export class HospitalizationFollowUp {
  @Column({ type: 'uuid', name: 'staffMembershipId', nullable: false })
  staffMembershipId!: string; // ✅ Stocké dans la BD (UUID)

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

  // ... autres champs
}
```

**Dans le Service** (Hypothétique):

```typescript
async createFollowup(dto: CreateFollowUpDto, user: any) {
  // Récupérer membershipId du JWT
  const staffMembershipId = user.membershipId; // UUID depuis token

  const followup = this.repository.create({
    ...dto,
    staffMembershipId,      // ✅ Assigné automatiquement
    createdByMembershipId: staffMembershipId,
  });

  return this.repository.save(followup);
}
```

---

## 5️⃣ STRUCTURE DES DONNÉES STAFF RETOURNÉES

### 5.1 Response DTO Staff

📁 [src/staff/dto/staff-response.dto.ts](src/staff/dto/staff-response.dto.ts)

```typescript
export class StaffResponseDto {
  publicId!: string; // UUID public (masque l'ID numérique)
  id!: number; // ✅ ID numérique exposé pour besoins internes

  nom!: string;
  prenom?: string;
  email!: string;

  role!: StaffRole; // MEDECIN, INFIRMIER, PHARMACIEN, etc.
  telephone!: string;
  positionTitle!: string; // Ex: "Médecin Généraliste"
  matricule!: string; // Ex: "MAT-2024-001"

  departmentId?: number;
  photoUrl?: string;
  speciality?: string;
  numeroOrdre?: string;
}
```

### 5.2 Login Staff DTO (Input)

📁 [src/staff/dto/login-staff.dto.ts](src/staff/dto/login-staff.dto.ts)

```typescript
export class LoginStaffDto {
  email!: string; // dr.dupont@hopital.com
  password!: string; // MedecinPass123
}
```

### 5.3 Staff Secure DTO

📁 [src/staff/dto/staff-secure.dto.ts](src/staff/dto/staff-secure.dto.ts)

**Création de Membership**:

```typescript
export class CreateStaffMembershipDto {
  identityId!: string; // UUID de l'identité (global)
  structureId!: string; // UUID de la structure/hôpital
  departmentId?: string; // UUID optionnel
  startDate!: string; // ISO 8601
  endDate?: string;
  positionTitle?: string;
  matricule?: string;
  notes?: string;
  justification!: string; // Audit trail
}
```

---

## 6️⃣ RÉSUMÉ - IDENTIFICATION vs CONTEXTUALISATION

| Concept          | Type           | Usage                                                        |
| ---------------- | -------------- | ------------------------------------------------------------ |
| **Identity ID**  | UUID           | Identification globale d'une personne (Dr. Dupont)           |
| **membershipId** | UUID           | ✅ Contexte de travail (Dr. Dupont @ Hôpital A, Cardiologie) |
| **staffId / id** | Numérique      | Ancien système ou besoins internes backend                   |
| **userId**       | Numérique      | ID numérique de la Structure (Hôpital A)                     |
| **structureId**  | UUID           | Référence UUID de la Structure                               |
| **departmentId** | Numérique/UUID | Département (peut être numérique ou UUID selon contexte)     |

---

## 7️⃣ FLUX COMPLET: Du Login à la Création Consultation

```mermaid
sequenceDiagram
    Frontend->>Backend: POST /auth/unified-login (email, password)
    Backend->>AuthSecureService: login(email, password)
    AuthSecureService->>BD: Chercher AuthAccount
    AuthSecureService->>Frontend: {tempToken, availableStructures[], identity}

    Frontend->>Frontend: Afficher structures disponibles
    Frontend->>Backend: POST /auth/select-structure (tempToken, membershipId)
    Backend->>AuthSecureService: selectStructure(tempToken, membershipId)
    AuthSecureService->>BD: Charger Membership + Identity
    AuthSecureService->>Frontend: {accessToken(membershipId), refreshToken, identity, membership}

    Frontend->>Frontend: Stocker JWT avec membershipId
    Frontend->>Frontend: Décoder JWT → récupérer membershipId

    Frontend->>Frontend: Créer consultation
    Frontend->>Backend: POST /consultation/create {patientId, medecinMembershipId}
    Backend->>Service: createConsultation(dto, user{membershipId})
    Service->>BD: INSERT Consultation avec medecinMembershipId
```

---

## 8️⃣ DONNÉES RETOURNÉES AU FRONTEND - FLUX UNIFIÉS

### Pour User (Frontend Web):

```json
{
  "access_token": "eyJh...",
  "refresh_token": "eyJh...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user_type": "user",
  "user": {
    "id": 1,
    "email": "user@hopital.com",
    "role": "USER",
    "type": "user"
  }
}
```

### Pour Staff (Frontend Web):

```json
{
  "tempToken": "eyJh...",
  "identity": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "fullName": "Dr. Jean Dupont",
    "email": "dr.dupont@hopital.com",
    "verified": true,
    "credentials": [...]
  },
  "availableStructures": [
    {
      "membershipId": "660e8400-e29b-41d4-a716-446655440001",
      "structureName": "Hôpital Central",
      "roles": ["MEDECIN_CHEF_SERVICE"],
      "departmentId": "770e8400-e29b-41d4-a716-446655440002"
    },
    {
      "membershipId": "660e8400-e29b-41d4-a716-446655440003",
      "structureName": "Clinique St-Luc",
      "roles": ["MEDECIN"]
    }
  ]
}
```

Après sélection de structure:

```json
{
  "accessToken": "eyJh... {membershipId: 660e8400..., type: staff}",
  "refreshToken": "eyJh...",
  "expiresIn": 3600,
  "identity": { ... },
  "membership": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "identityId": "550e8400-e29b-41d4-a716-446655440000",
    "structureId": "550e8400-e29b-41d4-a716-446655551111",
    "startDate": "2024-01-15",
    "roles": [...]
  },
  "permissions": ["read:consultations", "write:consultations", ...]
}
```

---

## 9️⃣ ⚠️ PROBLÈMES MAJEURS DÉTECTÉS

### 🔴 1. UserInfoDto ne contient pas membershipId

**Localisation**: [src/auth/dto/auth-response.dto.ts](src/auth/dto/auth-response.dto.ts)

```typescript
// ❌ Manquant:
membershipId?: string;        // UUID du staff membership
staffMembershipId?: string;    // Alias
```

**Impact**: Frontend ne peut pas envoyer `medecinMembershipId` dans les DTOs!

### 🔴 2. CreateFollowUpDto sans staffMembershipId

**Localisation**: [src/hospitalization/dto/create-followup.dto.ts](src/hospitalization/dto/create-followup.dto.ts)

```typescript
// ❌ Absent du DTO
staffMembershipId?: string;
```

**Impact**: Service doit deviner qui a créé le followup.

### 🟡 3. Inconsistance de nommage

- `medecinMembershipId` (consultation)
- `responsibleDoctorMembershipId` (hospitalization)
- `staffMembershipId` (followup entity)
- `createdByMembershipId` (audit)

---

## 🔟 RECOMMANDATIONS

1. **Ajouter à `UserInfoDto`**:

   ```typescript
   membershipId?: string;      // UUID du membership (si staff)
   structureId?: string;       // UUID de la structure
   ```

2. **Ajouter à `CreateFollowUpDto`**:

   ```typescript
   staffMembershipId?: string; // Ou depuis JWT automatiquement
   ```

3. **Normaliser le nommage**:
   - Utiliser `createdByMembershipId` partout (audit)
   - Utiliser `staffMembershipId` pour les responsables
   - Aliaser `medecinMembershipId` → `staffMembershipId`

4. **Frontend: Utiliser le JWT**:
   ```javascript
   const decoded = jwt_decode(token);
   const medecinMembershipId = decoded.membershipId; // ✅
   ```

---

## ANNEXE: Fichiers Analysés

| Fichier                                                                                                          | Contenu                         |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| [src/auth/auth.controller.ts](src/auth/auth.controller.ts)                                                       | Login endpoint                  |
| [src/auth/dto/auth-response.dto.ts](src/auth/dto/auth-response.dto.ts)                                           | Response user/staff             |
| [src/auth/services/auth-secure.service.ts](src/auth/services/auth-secure.service.ts)                             | Logique sécurisée (Étape 1 & 2) |
| [src/staff/dto/staff-response.dto.ts](src/staff/dto/staff-response.dto.ts)                                       | Données staff retournées        |
| [src/staff/dto/login-staff.dto.ts](src/staff/dto/login-staff.dto.ts)                                             | Input login staff               |
| [src/staff/dto/staff-secure.dto.ts](src/staff/dto/staff-secure.dto.ts)                                           | Création membership             |
| [src/consultation/dto/create-consultation.dto.ts](src/consultation/dto/create-consultation.dto.ts)               | Création consultation           |
| [src/hospitalization/dto/create-hospitalization.dto.ts](src/hospitalization/dto/create-hospitalization.dto.ts)   | Création hospitalisation        |
| [src/hospitalization/dto/create-followup.dto.ts](src/hospitalization/dto/create-followup.dto.ts)                 | Création suivi                  |
| [src/hospitalization/hospitalization-followup.entity.ts](src/hospitalization/hospitalization-followup.entity.ts) | Entity followup                 |
