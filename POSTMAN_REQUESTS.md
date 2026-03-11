# 📮 Requêtes Postman - Module Periodic Schedules

## 🔐 Variables de Collection

Créez ces variables dans Postman (Collection > Variables) :

- `baseUrl`: `http://localhost:3000/api`
- `token`: (sera rempli automatiquement après login)
- `scheduleId`: (sera rempli automatiquement après création)
- `departmentId`: `11` (ou l'ID d'un département existant)
- `medecinChefId`: (ID d'un staff médecin)
- `permanentId1`, `permanentId2`: (IDs de staff permanents)
- `gardienId1`, `gardienId2`: (IDs de staff gardiens)

---

## 1️⃣ AUTHENTIFICATION

### Unified Login
```
POST {{baseUrl}}/auth/unified-login
Content-Type: application/json

{
  "email": "tryphemasank@gmail.com",
  "password": "Tryphene2024."
}
```

**Test Script** (pour sauvegarder le token automatiquement) :
```javascript
if (pm.response.code === 200) {
    var jsonData = pm.response.json();
    if (jsonData.data && jsonData.data.access_token) {
        pm.collectionVariables.set('token', jsonData.data.access_token);
    } else if (jsonData.access_token) {
        pm.collectionVariables.set('token', jsonData.access_token);
    }
}
```

---

## 2️⃣ DÉPARTEMENTS

### Get All Departments
```
GET {{baseUrl}}/department
Authorization: Bearer {{token}}
```

---

## 3️⃣ STAFF

### Get All Staff
```
GET {{baseUrl}}/staff?limit=100
Authorization: Bearer {{token}}
```

---

## 4️⃣ PROGRAMMES PÉRIODIQUES

### Create Periodic Schedule (WEEKLY - PERMANENCE)
```
POST {{baseUrl}}/periodic-schedules
Authorization: Bearer {{token}}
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

**Test Script** (pour sauvegarder l'ID) :
```javascript
if (pm.response.code === 201 || pm.response.code === 200) {
    var jsonData = pm.response.json();
    var schedule = jsonData.data || jsonData;
    if (schedule.id) {
        pm.collectionVariables.set('scheduleId', schedule.id.toString());
    }
}
```

### Create Periodic Schedule (MONTHLY - GARDE)
```
POST {{baseUrl}}/periodic-schedules
Authorization: Bearer {{token}}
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

### Create Periodic Schedule (WEEKLY - BLOC_OPERATOIRE)
```
POST {{baseUrl}}/periodic-schedules
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "periodType": "WEEKLY",
  "startDate": "2026-01-01",
  "endDate": "2026-01-08",
  "type": "BLOC_OPERATOIRE",
  "departmentId": 11,
  "notes": "Programme hebdomadaire de test - BLOC_OPERATOIRE"
}
```

### Get All Periodic Schedules
```
GET {{baseUrl}}/periodic-schedules?page=1&limit=10
Authorization: Bearer {{token}}
```

### Get Periodic Schedule by ID
```
GET {{baseUrl}}/periodic-schedules/{{scheduleId}}
Authorization: Bearer {{token}}
```

---

## 5️⃣ ASSIGNATIONS JOURNALIÈRES

### Add Daily Assignment (PERMANENCE)
```
POST {{baseUrl}}/periodic-schedules/{{scheduleId}}/days
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "date": "2026-01-02",
  "medecinChefId": 12,
  "permanents": [
    {
      "staffId": 13,
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Permanent principal"
    },
    {
      "staffId": 14,
      "shiftType": "MATIN",
      "notes": "Permanent matin"
    }
  ]
}
```

### Add Daily Assignment (GARDE)
```
POST {{baseUrl}}/periodic-schedules/{{scheduleId}}/days
Authorization: Bearer {{token}}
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

**Note**: Utilisez maintenant `medecinChefPublicId` et `staffPublicId` (UUID) au lieu des IDs numériques.

### Add Daily Assignment (BLOC_OPERATOIRE)
```
POST {{baseUrl}}/periodic-schedules/{{scheduleId}}/days
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "date": "2026-01-02",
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
      "staffPublicId": "d29e8aa3-950d-4672-b992-2282026efc1c",
      "scheduleRole": "INSTRUMENTISTE",
      "shiftType": "MATIN",
      "notes": "Instrumentiste matin"
    }
  ]
}
```

**Note**: Utilisez maintenant `staffPublicId` (UUID) au lieu des IDs numériques.

---

## 6️⃣ GESTION DES STATUTS

### Confirm Schedule
```
PATCH {{baseUrl}}/periodic-schedules/{{scheduleId}}/status?status=CONFIRMED
Authorization: Bearer {{token}}
```

### Activate Schedule
```
PATCH {{baseUrl}}/periodic-schedules/{{scheduleId}}/status?status=ACTIVE
Authorization: Bearer {{token}}
```

### Cancel Schedule
```
PATCH {{baseUrl}}/periodic-schedules/{{scheduleId}}/status?status=CANCELLED
Authorization: Bearer {{token}}
```

---

## 7️⃣ SUPPRESSION

### Delete Periodic Schedule
```
DELETE {{baseUrl}}/periodic-schedules/{{scheduleId}}
Authorization: Bearer {{token}}
```

⚠️ **Note**: La suppression n'est possible que si le statut est `DRAFT`.

---

## 📋 Ordre Recommandé de Test

1. **Unified Login** → Récupère le token
2. **Get All Departments** → Récupère les départements disponibles
3. **Get All Staff** → Récupère le staff et note les IDs
4. **Create Periodic Schedule** → Crée un programme (l'ID est sauvegardé automatiquement)
5. **Add Daily Assignment** → Ajoute les assignations pour un jour
6. **Get Periodic Schedule by ID** → Vérifie que tout est bien enregistré
7. **Confirm Schedule** → Change le statut à CONFIRMED
8. **Activate Schedule** → Change le statut à ACTIVE
9. **Get All Periodic Schedules** → Liste tous les programmes

---

## 🔍 Valeurs des Enums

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
- `MATIN` - Matin (06h-14h)
- `APRES_MIDI` - Après-midi (14h-22h)
- `NUIT` - Nuit (22h-06h)
- `JOURNEE_COMPLETE` - Journée complète (08h-18h)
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

## ⚠️ Validations Métier

### PERMANENCE
- ✅ `medecinChefId` obligatoire
- ✅ Au moins 1 `permanent` requis
- ❌ Pas de `gardien` autorisé

### GARDE
- ✅ `medecinChefId` obligatoire
- ✅ Au moins 1 `gardien` requis
- ❌ Pas de `permanent` autorisé

### BLOC_OPERATOIRE
- ✅ Au moins 1 `blocStaffAssignment` requis
- ❌ Pas de `medecinChef`, `permanent`, ou `gardien` autorisé

---

## 🔒 Permissions

Tous les endpoints nécessitent :
- **Authorization**: `Bearer {{token}}`
- **Role**: `ADMIN_LOCAL` (sauf GET qui accepte aussi MEDECIN, INFIRMIER, SECRETAIRE)

