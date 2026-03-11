# 🏗️ ARCHITECTURE: Flow de Login et Utilisation du membershipId

## Diagramme Global: Login → Formulaires

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND LOGIN FLOW                              │
└─────────────────────────────────────────────────────────────────────────┘

USER FORM (email/password)
    ↓
    ├─→ POST /auth/unified-login
    │   ├─→ Backend: AuthSecureService.login()
    │   ├─→ Check AuthAccount + Identity
    │   └─→ Response: {
    │       tempToken: "JWT(15min)",
    │       identity: {id: UUID, ...},
    │       availableStructures: [
    │         {membershipId: UUID, structureName: "Hôpital A", roles: [...]},
    │         {membershipId: UUID, structureName: "Hôpital B", roles: [...]}
    │       ]
    │     }
    │
    └─→ AFFICHER: Liste structures → User sélectionne

        STRUCTURE SELECTED
        ↓
        POST /auth/select-structure
        ├─→ Body: {tempToken, membershipId}
        │   └─→ Backend: AuthSecureService.selectStructure()
        │       └─→ Load Membership + Check Status
        │
        └─→ Response: {
            accessToken: "JWT(1h) {membershipId, sub, type: staff, ...}",
            refreshToken: "JWT(7d) {membershipId, type: staff, ...}",
            expiresIn: 3600,
            identity: {...},
            membership: {...},
            permissions: [...]
          }

        STOCK TOKEN
        ├─→ localStorage.setItem('access_token', response.accessToken)
        └─→ Store membershipId for later use


┌─────────────────────────────────────────────────────────────────────────┐
│                   FORMULAIRES: Comment utiliser membershipId             │
└─────────────────────────────────────────────────────────────────────────┘

CONSULTATION FORM:
  Patient: [Select Patient] → patientId: 42
  Médecin: [Auto-filled from JWT] → medecinMembershipId: "660e8400..."
  Motif: [Text input]

  Submit:
  POST /consultation/create
  Body: {
    patientId: 42,
    medecinMembershipId: "660e8400-e29b-41d4-a716-446655440001",
    motifEtPlaintes: "Fièvre",
    ...
  }
  Header: Authorization: Bearer {access_token with membershipId}

  Backend Service:
  ├─→ validateMembershipId(dto.medecinMembershipId)
  ├─→ Check permissions using req.user.membershipId
  └─→ Save: Consultation.medecinMembershipId = "660e8400..."


HOSPITALISATION FORM:
  Patient: [Select] → patientId: 42
  Responsable: [Auto-filled] → responsibleDoctorMembershipId: "660e8400..."
  Département: [Select from dropdown] → departmentId: 3
  Motif: [Text]

  Submit:
  POST /hospitalization/create
  Body: {
    patientId: 42,
    responsibleDoctorMembershipId: "660e8400-e29b-41d4-a716-446655440001",
    departmentId: 3,
    admissionReason: "Pneumonie",
    ...
  }

  Backend Service:
  └─→ Save: Hospitalization.responsibleDoctorMembershipId = "660e8400..."


FOLLOWUP FORM:
  Notes: [Text]
  Temperature: [Number]
  Blood Pressure: [Text]

  Submit:
  POST /hospitalization/followup/create
  Body: {
    hospitalizationId: 1,
    notes: "Patient stable",
    temperature: 37.2,
    bloodPressure: "120/80",
    ... (NO staffMembershipId in DTO)
  }
  Header: Authorization: Bearer {access_token with membershipId}

  Backend Service:
  ├─→ Extract: staffMembershipId = req.user.membershipId (from JWT)
  └─→ Save: FollowUp.staffMembershipId = "660e8400..."
             FollowUp.createdByMembershipId = "660e8400..." (audit)
```

---

## Tableau: Où Obtenir les IDs

```
┌──────────────────────────────────────────────────────────────────────────┐
│                      SOURCE DES IDs POUR FORMULAIRES                     │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│  medecinMembershipId / responsibleDoctorMembershipId / staffMembershipId │
│  ────────────────────────────────────────────────────────────────────────│
│  Source: JWT Token (après login + sélection structure)                  │
│  │                                                                        │
│  └─→ const token = localStorage.getItem('access_token')                 │
│      const decoded = jwt_decode(token)                                   │
│      const membershipId = decoded.membershipId                           │
│      // ✅ Utiliser directement dans les DTOs                           │
│      // Format: UUID "660e8400-e29b-41d4-a716-446655440001"            │
│                                                                           │
│  ────────────────────────────────────────────────────────────────────────│
│                                                                           │
│  patientId                                                               │
│  ────────────────────────────────────────────────────────────────────────│
│  Source: Sélection dans le formulaire (Patient dropdown/search)         │
│  │                                                                        │
│  └─→ const patientId = document.getElementById('patientSelect').value   │
│      // Format: Numérique 42                                             │
│                                                                           │
│  ────────────────────────────────────────────────────────────────────────│
│                                                                           │
│  departmentId (pour Hospitalisation)                                     │
│  ────────────────────────────────────────────────────────────────────────│
│  Source: Sélection dans le formulaire (Department dropdown)             │
│  │                                                                        │
│  └─→ const departmentId = document.getElementById('depSelect').value    │
│      // Format: Numérique 3                                              │
│                                                                           │
│  ────────────────────────────────────────────────────────────────────────│
│                                                                           │
│  structureId (Info seulement, rarement envoyé)                          │
│  ────────────────────────────────────────────────────────────────────────│
│  Source: JWT Token                                                       │
│  │                                                                        │
│  └─→ const decoded = jwt_decode(localStorage.getItem('access_token'))   │
│      const structureId = decoded.structureId                             │
│      // Format: UUID "550e8400-e29b-41d4-a716-446655551111"            │
│                                                                           │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## Structure JWT (Access Token) - Staff

```
HEADER:
{
  "alg": "HS256",
  "typ": "JWT"
}

PAYLOAD:
{
  // Identification
  "sub": "550e8400-e29b-41d4-a716-446655440000",  // ← Identity UUID
  "type": "staff",                                 // ← Type utilisateur

  // Contexte Membership (CRITIQUE)
  "membershipId": "660e8400-e29b-41d4-a716-446655440001",  // ← À UTILISER
  "structureId": "550e8400-e29b-41d4-a716-446655551111",
  "departmentId": "770e8400-e29b-41d4-a716-446655440002",

  // Rôles & Permissions
  "roles": ["MEDECIN", "MEDECIN_CHEF_SERVICE"],

  // Backend Internal
  "userId": 1,  // ID numérique de la structure

  // Token Binding (Sécurité)
  "sessionId": "sess-123456",
  "deviceFingerprint": "abc123def456",
  "userAgentHash": "hash123",
  "ipAddressHash": "hash456",

  // JWT Metadata
  "jti": "550e8400-e29b-41d4-a716-446655440000",
  "iat": 1706745600,  // Timestamp émission
  "exp": 1706749200   // Timestamp expiration (iat + 3600)
}

SIGNATURE:
HMACSHA256(
  base64UrlEncode(header) + "." +
  base64UrlEncode(payload),
  secret
)
```

---

## Checklist: Frontend Implementation

```
LOGIN FLOW:
  [ ] POST /auth/unified-login avec (email, password)
  [ ] Afficher availableStructures
  [ ] Laisser user sélectionner une structure
  [ ] Récupérer membershipId de la structure sélectionnée

STRUCTURE SELECTION:
  [ ] POST /auth/select-structure avec (tempToken, membershipId)
  [ ] Stocker accessToken dans localStorage
  [ ] Décoder JWT et extraire membershipId

CONSULTATION:
  [ ] Form with [Patient Select] [Auto-Medecin] [Motif] [Details]
  [ ] Récupérer membershipId du JWT (decoded)
  [ ] POST /consultation/create avec {patientId, medecinMembershipId, ...}
  [ ] Vérifier réponse: consultationId créé

HOSPITALISATION:
  [ ] Form with [Patient] [Responsable] [Department] [Reason] [Details]
  [ ] Récupérer membershipId du JWT
  [ ] POST /hospitalization/create avec {patientId, responsibleDoctorMembershipId, departmentId, ...}
  [ ] Vérifier réponse: hospitalizationId créé

FOLLOWUP:
  [ ] Form with [Notes] [Vitals] [Medication]
  [ ] ⚠️ NE PAS envoyer staffMembershipId (backend le récupère du JWT)
  [ ] POST /hospitalization/followup/create avec {hospitalizationId, notes, ...}
  [ ] Vérifier BD: staffMembershipId présent dans record

ERROR HANDLING:
  [ ] membershipId manquant → Redemander login+structure selection
  [ ] Token expiré → Refresh token automatique
  [ ] Permission denied → Afficher erreur user-friendly
  [ ] Validation errors → Afficher dans le formulaire
```

---

## Comparaison: Ancien vs Nouveau Système

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    ANCIEN SYSTÈME (LEGACY)                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Login Response:                                                         │
│  {                                                                       │
│    user: {                                                               │
│      id: 42,           ← Numérique (staffId)                            │
│      email: "...",                                                       │
│      role: "MEDECIN"                                                     │
│    }                                                                      │
│  }                                                                        │
│                                                                          │
│  JWT Payload:                                                            │
│  {                                                                       │
│    sub: 42,            ← Numérique (staffId)                            │
│    role: "MEDECIN"                                                       │
│  }                                                                        │
│                                                                          │
│  Problème: Pas d'UUID, pas de contexte structure/département             │
│            → Utilisation fragile des IDs                                 │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                    NOUVEAU SYSTÈME (MODERN)                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Login Step 1 Response:                                                  │
│  {                                                                       │
│    tempToken: "JWT",                                                     │
│    identity: {                                                           │
│      id: "550e8400-...",     ← UUID (Identity globale)                  │
│      fullName: "Dr. Dupont",                                            │
│      verified: true                                                      │
│    },                                                                     │
│    availableStructures: [                                               │
│      {                                                                   │
│        membershipId: "660e8400-...",  ← UUID (Contexte)                │
│        structureName: "Hôpital A",                                       │
│        roles: ["MEDECIN"]                                                │
│      }                                                                    │
│    ]                                                                      │
│  }                                                                        │
│                                                                          │
│  Login Step 2 Response:                                                  │
│  {                                                                       │
│    accessToken: "JWT",                                                   │
│    identity: {...}                                                       │
│    membership: {...}                                                     │
│  }                                                                        │
│                                                                          │
│  JWT Payload:                                                            │
│  {                                                                       │
│    sub: "550e8400-...",          ← UUID (Identity)                     │
│    type: "staff",                ← Type explicite                        │
│    membershipId: "660e8400-...", ← UUID (Contexte critical!)           │
│    structureId: "550e8400-...",  ← UUID (Structure)                    │
│    roles: ["MEDECIN"]                                                    │
│  }                                                                        │
│                                                                          │
│  Avantages:                                                              │
│  ✅ Identification unique globale (UUID Identity)                       │
│  ✅ Contexte structure explicite (membershipId)                         │
│  ✅ Support multi-structure (sélection possible)                        │
│  ✅ Traçabilité complete (audit trail avec membershipId)               │
│  ✅ Permissions par contexte (scope-based)                              │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Timing & Performance

```
LOGIN FLOW TIMING:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

User Input (email/password)
  ↓ (~100ms)

POST /auth/unified-login
  ├─→ Backend: Find AuthAccount (~50ms)
  ├─→ Backend: Verify password + hash (~300ms - Argon2)
  ├─→ Backend: Load Identity + Memberships (~100ms)
  ├─→ Backend: Build response (~50ms)
  └─→ Total: ~500ms

Response received + Parse
  ├─→ Display availableStructures (~50ms)
  └─→ User selects structure (~1-5 sec)

POST /auth/select-structure
  ├─→ Backend: Validate tempToken (~50ms)
  ├─→ Backend: Load Membership (~100ms)
  ├─→ Backend: Check permissions (~100ms)
  ├─→ Backend: Generate JWT (~100ms)
  └─→ Total: ~350ms

Store token + Decode
  ├─→ localStorage.setItem (~10ms)
  ├─→ jwt_decode (~20ms)
  └─→ Total: ~30ms

Ready for API calls
  └─→ Total time: ~1-2 seconds (user-friendly)


CONSULTATION CREATION TIMING:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Fill form (~5-10 seconds user time)

POST /consultation/create
  ├─→ Backend: Validate JWT + membershipId (~50ms)
  ├─→ Backend: Load Patient (~50ms)
  ├─→ Backend: Validate Membership (~50ms)
  ├─→ Backend: Check permissions (~100ms)
  ├─→ Backend: Create entity + Save (~200ms)
  └─→ Total: ~450ms

Response + Redirect
  └─→ Total time: ~5-10 seconds (acceptable)
```
