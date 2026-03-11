# 📮 Requêtes Réelles - Module Periodic Schedules

## 🔐 Variables

- **Base URL**: `http://localhost:3000/api`
- **Email ADMIN_LOCAL**: `tryphemasank@gmail.com`
- **Password**: `Tryphene2024.`

## 📋 Staff Disponibles (avec PublicId)

| Nom              | PublicId                               | Rôle        | Email                             |
| ---------------- | -------------------------------------- | ----------- | --------------------------------- |
| Tryphene Masanka | `af70b965-cd0d-4c5f-b69d-d3c2357de5ca` | ADMIN_LOCAL | tryphemasank@gmail.com            |
| Admin Local      | `de7baf45-7591-4d18-ad2b-ed9b95bbb817` | ADMIN_LOCAL | admin.local@hopital-central.com   |
| Rufus Mutombo    | `f7a4d174-c1f0-4d4a-93da-a195565c8881` | MEDECIN     | rufus.mutombo@hopital-central.com |
| Marie Martin     | `524d4ea0-6266-44b0-8910-7c849ab028cf` | INFIRMIER   | marie.martin@hopital-central.com  |
| Jean Dupont      | `d29e8aa3-950d-4672-b992-2282026efc1c` | SECRETAIRE  | jean.dupont@hopital-central.com   |

---

## 1️⃣ AUTHENTIFICATION

```http
POST http://localhost:3000/api/auth/unified-login
Content-Type: application/json

{
  "email": "tryphemasank@gmail.com",
  "password": "Tryphene2024."
}
```

**Réponse attendue** :

```json
{
  "status": 200,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user_type": "staff",
    "staff": {
      "publicId": "af70b965-cd0d-4c5f-b69d-d3c2357de5ca",
      "role": "ADMIN_LOCAL",
      ...
    }
  }
}
```

**💾 Copiez le `access_token` pour les requêtes suivantes**

---

## 2️⃣ RÉCUPÉRER LES DÉPARTEMENTS

```http
GET http://localhost:3000/api/department
Authorization: Bearer {VOTRE_TOKEN}
```

**💾 Notez l'ID d'un département** (ex: `departmentId: 11`)

---

## 3️⃣ CRÉER UN PROGRAMME PÉRIODIQUE (WEEKLY - PERMANENCE)

```http
POST http://localhost:3000/api/periodic-schedules
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "periodType": "WEEKLY",
  "startDate": "2026-01-01",
  "endDate": "2026-01-08",
  "type": "PERMANENCE",
  "departmentId": 11,
  "notes": "Programme hebdomadaire de test - PERMANENCE"
}
```

**Réponse attendue** :

```json
{
  "status": 201,
  "data": {
    "id": 1,
    "publicId": "uuid-here",
    "periodType": "WEEKLY",
    "startDate": "2026-01-01",
    "endDate": "2026-01-08",
    "type": "PERMANENCE",
    "status": "DRAFT",
    ...
  }
}
```

**💾 Notez l'ID du programme créé** (ex: `scheduleId: 1`)

---

## 4️⃣ AJOUTER DES ASSIGNATIONS JOURNALIÈRES (PERMANENCE)

**Pour PERMANENCE, il faut :**

- ✅ `medecinChefPublicId` (obligatoire)
- ✅ `permanents` (minimum 1, avec `staffPublicId`)

```http
POST http://localhost:3000/api/periodic-schedules/1/days
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "date": "2026-01-02",
  "medecinChefPublicId": "f7a4d174-c1f0-4d4a-93da-a195565c8881",
  "permanents": [
    {
      "staffPublicId": "f7a4d174-c1f0-4d4a-93da-a195565c8881",
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Médecin permanent"
    },
    {
      "staffPublicId": "524d4ea0-6266-44b0-8910-7c849ab028cf",
      "shiftType": "MATIN",
      "notes": "Infirmier permanent matin"
    }
  ]
}
```

**Remplacez `1` par l'ID réel du programme créé à l'étape 3**

---

## 5️⃣ CRÉER UN PROGRAMME (MONTHLY - GARDE)

```http
POST http://localhost:3000/api/periodic-schedules
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "periodType": "MONTHLY",
  "startDate": "2026-01-01",
  "endDate": "2026-01-31",
  "type": "GARDE",
  "departmentId": 11,
  "notes": "Programme mensuel de test - GARDE"
}
```

---

## 6️⃣ AJOUTER DES ASSIGNATIONS JOURNALIÈRES (GARDE)

**Pour GARDE, il faut :**

- ✅ `medecinChefPublicId` (obligatoire)
- ✅ `gardiens` (minimum 1, avec `staffPublicId`)

```http
POST http://localhost:3000/api/periodic-schedules/2/days
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "date": "2026-01-02",
  "medecinChefPublicId": "f7a4d174-c1f0-4d4a-93da-a195565c8881",
  "gardiens": [
    {
      "staffPublicId": "524d4ea0-6266-44b0-8910-7c849ab028cf",
      "shiftType": "NUIT",
      "notes": "Gardien de nuit"
    },
    {
      "staffPublicId": "d29e8aa3-950d-4672-b992-2282026efc1c",
      "shiftType": "GARDE_24H",
      "notes": "Gardien 24h"
    }
  ]
}
```

**Remplacez `2` par l'ID réel du programme GARDE créé**

---

## 7️⃣ CRÉER UN PROGRAMME (WEEKLY - BLOC_OPERATOIRE)

**⚠️ Note**: Le département doit avoir `hasSurgicalBlock: true`

```http
POST http://localhost:3000/api/periodic-schedules
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "periodType": "WEEKLY",
  "startDate": "2026-01-15",
  "endDate": "2026-01-22",
  "type": "BLOC_OPERATOIRE",
  "departmentId": 11,
  "notes": "Programme hebdomadaire de test - BLOC_OPERATOIRE"
}
```

---

## 8️⃣ AJOUTER DES ASSIGNATIONS JOURNALIÈRES (BLOC_OPERATOIRE)

**Pour BLOC_OPERATOIRE, il faut :**

- ✅ `blocStaffAssignments` (minimum 1, avec `staffPublicId` et `scheduleRole`)
- ❌ Pas de `medecinChefPublicId`
- ❌ Pas de `permanents` ou `gardiens`

```http
POST http://localhost:3000/api/periodic-schedules/3/days
Authorization: Bearer {VOTRE_TOKEN}
Content-Type: application/json

{
  "date": "2026-01-16",
  "blocStaffAssignments": [
    {
      "staffPublicId": "f7a4d174-c1f0-4d4a-93da-a195565c8881",
      "scheduleRole": "CHIRURGIEN",
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Chirurgien principal"
    },
    {
      "staffPublicId": "524d4ea0-6266-44b0-8910-7c849ab028cf",
      "scheduleRole": "ANESTHESISTE",
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Anesthésiste"
    },
    {
      "staffPublicId": "524d4ea0-6266-44b0-8910-7c849ab028cf",
      "scheduleRole": "INSTRUMENTISTE",
      "shiftType": "MATIN",
      "notes": "Instrumentiste matin"
    }
  ]
}
```

**Remplacez `3` par l'ID réel du programme BLOC_OPERATOIRE créé**

---

## 9️⃣ LISTER TOUS LES PROGRAMMES

```http
GET http://localhost:3000/api/periodic-schedules?page=1&limit=10
Authorization: Bearer {VOTRE_TOKEN}
```

---

## 🔟 RÉCUPÉRER LES DÉTAILS D'UN PROGRAMME

```http
GET http://localhost:3000/api/periodic-schedules/1
Authorization: Bearer {VOTRE_TOKEN}
```

**Remplacez `1` par l'ID réel du programme**

---

## 1️⃣1️⃣ CONFIRMER UN PROGRAMME

```http
PATCH http://localhost:3000/api/periodic-schedules/1/status?status=CONFIRMED
Authorization: Bearer {VOTRE_TOKEN}
```

---

## 1️⃣2️⃣ ACTIVER UN PROGRAMME

```http
PATCH http://localhost:3000/api/periodic-schedules/1/status?status=ACTIVE
Authorization: Bearer {VOTRE_TOKEN}
```

---

## 1️⃣3️⃣ ANNULER UN PROGRAMME

```http
PATCH http://localhost:3000/api/periodic-schedules/1/status?status=CANCELLED
Authorization: Bearer {VOTRE_TOKEN}
```

---

## 1️⃣4️⃣ SUPPRIMER UN PROGRAMME

**⚠️ Ne peut être supprimé que si le statut est DRAFT**

```http
DELETE http://localhost:3000/api/periodic-schedules/1
Authorization: Bearer {VOTRE_TOKEN}
```

---

## 📋 Valeurs des Enums

### PeriodicScheduleType

- `WEEKLY` - Hebdomadaire
- `MONTHLY` - Mensuel

### ScheduleType

- `PERMANENCE` - Permanence
- `GARDE` - Garde
- `BLOC_OPERATOIRE` - Bloc opératoire

### ScheduleStatus

- `DRAFT` - Brouillon
- `CONFIRMED` - Confirmé
- `ACTIVE` - Actif
- `COMPLETED` - Terminé
- `CANCELLED` - Annulé

### ShiftType

- `MATIN` - Matin
- `APRES_MIDI` - Après-midi
- `NUIT` - Nuit
- `JOURNEE_COMPLETE` - Journée complète
- `GARDE_24H` - Garde 24h

### ScheduleRole (pour BLOC_OPERATOIRE)

- `CHIRURGIEN` - Chirurgien
- `ANESTHESISTE` - Anesthésiste
- `INSTRUMENTISTE` - Instrumentiste
- `INFIRMIER` - Infirmier
- `MEDECIN_CHEF_DU_JOUR` - Médecin chef du jour
- `PERMANENT` - Permanent
- `GARDIEN` - Gardien

---

## ⚠️ Règles de Validation

### PERMANENCE

- ✅ `medecinChefPublicId` obligatoire
- ✅ Au moins 1 `permanent` requis
- ❌ Pas de `gardien` autorisé
- ❌ Pas de `blocStaffAssignments` autorisé

### GARDE

- ✅ `medecinChefPublicId` obligatoire
- ✅ Au moins 1 `gardien` requis
- ❌ Pas de `permanent` autorisé
- ❌ Pas de `blocStaffAssignments` autorisé

### BLOC_OPERATOIRE

- ✅ Au moins 1 `blocStaffAssignment` requis
- ❌ Pas de `medecinChefPublicId` autorisé
- ❌ Pas de `permanent` autorisé
- ❌ Pas de `gardien` autorisé

---

## 🔒 Permissions

- **Création/Modification/Suppression** : `ADMIN_LOCAL` uniquement
- **Lecture** : `ADMIN_LOCAL`, `MEDECIN`, `INFIRMIER`, `SECRETAIRE`

---

## 📝 Notes Importantes

1. **Dates** : Format `YYYY-MM-DD` (ex: `2026-01-01`)
2. **PublicIds** : Format UUID (ex: `f7a4d174-c1f0-4d4a-93da-a195565c8881`)
3. **DepartmentId** : ID numérique (à récupérer via GET /department)
4. **ScheduleId** : ID numérique (retourné lors de la création)
5. **Statut** : Les programmes ACTIVE ne peuvent pas être modifiés
6. **Suppression** : Uniquement si statut = DRAFT
