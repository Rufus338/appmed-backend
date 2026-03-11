# 🧪 Guide de Test - Module Periodic Schedules

## 📋 Données Disponibles

D'après la réponse `/staff`, voici les membres du staff disponibles :

### ADMIN_LOCAL (2 membres)

- **Tryphene Masanka** (`tryphemasank@gmail.com`) - ADMIN_LOCAL
- **Admin Local** (`admin.local@hopital-central.com`) - ADMIN_LOCAL

### MEDECIN (1 membre)

- **Rufus Mutombo** (`rufus.mutombo@hopital-central.com`) - MEDECIN

### INFIRMIER (1 membre)

- **Marie Martin** (`marie.martin@hopital-central.com`) - INFIRMIER

### SECRETAIRE (1 membre)

- **Jean Dupont** (`jean.dupont@hopital-central.com`) - SECRETAIRE

---

## ⚠️ Important : IDs Numériques

**Les réponses JSON ne montrent que `publicId` (UUID), mais les endpoints utilisent des IDs numériques (`id`).**

Le `StaffResponseDto` masque intentionnellement les IDs numériques pour des raisons de sécurité (`@Exclude()`).

### Pour obtenir les IDs numériques :

**Option 1 : Via PostgreSQL (Recommandé)**

```sql
SELECT id, "publicId", nom, prenom, email, role
FROM staff
WHERE "isDeleted" = false
ORDER BY id;
```

**Option 2 : Via Swagger/Postman - Endpoint GET /staff/{id}** (si disponible)
Vérifiez si un endpoint individuel retourne l'ID.

**Option 3 : Modifier temporairement le DTO (Développement uniquement)**
Vous pouvez temporairement commenter `@Exclude()` dans `StaffResponseDto` pour voir les IDs, puis le remettre après les tests.

**Note**: Les IDs dans les exemples ci-dessous sont des valeurs fictives. Remplacez-les par les IDs réels de votre base de données.

---

## 🧪 Tests Recommandés

### 1. Récupérer les Départements

```http
GET http://localhost:3000/api/department
Authorization: Bearer {{token}}
```

**Notez l'ID d'un département** pour les tests suivants (par exemple : `departmentId: 11`).

---

### 2. Créer un Programme Périodique (WEEKLY - PERMANENCE)

```http
POST http://localhost:3000/api/periodic-schedules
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

**Résultat attendu** :

- Status: 201 Created
- Un objet `PeriodicSchedule` avec `id`, `status: "DRAFT"`, etc.
- **Notez l'ID du programme créé** pour les tests suivants

---

### 3. Ajouter des Assignations Journalières (PERMANENCE)

Pour PERMANENCE, vous devez fournir :

- ✅ `medecinChefId` (obligatoire) - Utilisez l'ID du staff avec role MEDECIN ou ADMIN_LOCAL
- ✅ `permanents` (minimum 1) - Liste de staff avec `staffId`

**Exemple** :

```http
POST http://localhost:3000/api/periodic-schedules/{scheduleId}/days
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "date": "2026-01-02",
  "medecinChefId": 6,
  "permanents": [
    {
      "staffId": 6,
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Médecin permanent"
    },
    {
      "staffId": 4,
      "shiftType": "MATIN",
      "notes": "Infirmier permanent matin"
    }
  ]
}
```

**Remplacez** :

- `{scheduleId}` par l'ID du programme créé à l'étape 2
- `medecinChefId: 6` par l'ID réel de **Rufus Mutombo** (MEDECIN)
- `permanents[0].staffId: 6` par l'ID réel du médecin
- `permanents[1].staffId: 4` par l'ID réel de **Marie Martin** (INFIRMIER)

---

### 4. Créer un Programme (GARDE)

```http
POST http://localhost:3000/api/periodic-schedules
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "periodType": "WEEKLY",
  "startDate": "2026-01-08",
  "endDate": "2026-01-15",
  "type": "GARDE",
  "departmentId": 11,
  "notes": "Programme hebdomadaire de test - GARDE"
}
```

### 5. Ajouter des Assignations Journalières (GARDE)

Pour GARDE, vous devez fournir :

- ✅ `medecinChefId` (obligatoire)
- ✅ `gardiens` (minimum 1)

**Exemple** :

```http
POST http://localhost:3000/api/periodic-schedules/{scheduleId}/days
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "date": "2026-01-09",
  "medecinChefId": 6,
  "gardiens": [
    {
      "staffId": 4,
      "shiftType": "NUIT",
      "notes": "Gardien de nuit"
    },
    {
      "staffId": 5,
      "shiftType": "GARDE_24H",
      "notes": "Gardien 24h"
    }
  ]
}
```

**Remplacez** :

- `medecinChefId: 6` par l'ID réel du médecin
- `gardiens[0].staffId: 4` par l'ID réel de **Marie Martin** (INFIRMIER) - peut servir de gardien
- `gardiens[1].staffId: 5` par l'ID réel d'un autre staff

---

### 6. Créer un Programme (BLOC_OPERATOIRE)

```http
POST http://localhost:3000/api/periodic-schedules
Authorization: Bearer {{token}}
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

**Note** : Le département doit avoir `hasSurgicalBlock: true`.

### 7. Ajouter des Assignations Journalières (BLOC_OPERATOIRE)

Pour BLOC_OPERATOIRE, vous devez fournir :

- ✅ `blocStaffAssignments` (minimum 1)

**Exemple** :

```http
POST http://localhost:3000/api/periodic-schedules/{scheduleId}/days
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "date": "2026-01-16",
  "blocStaffAssignments": [
    {
      "staffId": 6,
      "scheduleRole": "CHIRURGIEN",
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Chirurgien principal"
    },
    {
      "staffId": 4,
      "scheduleRole": "ANESTHESISTE",
      "shiftType": "JOURNEE_COMPLETE",
      "notes": "Anesthésiste"
    },
    {
      "staffId": 5,
      "scheduleRole": "INSTRUMENTISTE",
      "shiftType": "MATIN",
      "notes": "Instrumentiste matin"
    }
  ]
}
```

**Remplacez** :

- `blocStaffAssignments[0].staffId: 6` par l'ID réel de **Rufus Mutombo** (MEDECIN) - role CHIRURGIEN
- `blocStaffAssignments[1].staffId: 4` par l'ID réel de **Marie Martin** (INFIRMIER) - role ANESTHESISTE
- `blocStaffAssignments[2].staffId: 5` par l'ID réel d'un autre staff - role INSTRUMENTISTE

---

## 📊 Résumé des IDs à Remplacer

| Staff            | PublicId                               | Rôle        | ID Numérique à Utiliser  |
| ---------------- | -------------------------------------- | ----------- | ------------------------ |
| Tryphene Masanka | `af70b965-cd0d-4c5f-b69d-d3c2357de5ca` | ADMIN_LOCAL | **À récupérer de la DB** |
| Rufus Mutombo    | `f7a4d174-c1f0-4d4a-93da-a195565c8881` | MEDECIN     | **À récupérer de la DB** |
| Marie Martin     | `524d4ea0-6266-44b0-8910-7c849ab028cf` | INFIRMIER   | **À récupérer de la DB** |
| Jean Dupont      | `d29e8aa3-950d-4672-b992-2282026efc1c` | SECRETAIRE  | **À récupérer de la DB** |

---

## 🔍 Comment Obtenir les IDs Numériques

### Option 1 : Via la Base de Données (Recommandé)

Connectez-vous à votre base de données PostgreSQL et exécutez le script `GET_STAFF_IDS.sql` :

```sql
SELECT
    id,
    "publicId",
    nom,
    prenom,
    email,
    role,
    "positionTitle",
    matricule
FROM staff
WHERE "isDeleted" = false
ORDER BY id;
```

Ou utilisez le fichier `GET_STAFF_IDS.sql` fourni dans le dossier backend.

### Option 2 : Via Swagger

1. Allez sur `http://localhost:3000/api/docs`
2. Testez l'endpoint GET `/staff`
3. Vérifiez si les IDs numériques sont retournés dans la réponse

### Option 3 : Vérifier les Logs du Serveur

Les logs peuvent parfois afficher les IDs lors des opérations.

---

## ✅ Checklist de Test

- [ ] Récupérer les départements et noter un `departmentId`
- [ ] Récupérer les IDs numériques des staff depuis la DB
- [ ] Créer un programme PERMANENCE (WEEKLY)
- [ ] Ajouter des assignations journalières PERMANENCE
- [ ] Créer un programme GARDE (WEEKLY)
- [ ] Ajouter des assignations journalières GARDE
- [ ] Créer un programme BLOC_OPERATOIRE (WEEKLY)
- [ ] Ajouter des assignations journalières BLOC_OPERATOIRE
- [ ] Lister tous les programmes (GET /periodic-schedules)
- [ ] Récupérer les détails d'un programme (GET /periodic-schedules/{id})
- [ ] Confirmer un programme (PATCH /periodic-schedules/{id}/status?status=CONFIRMED)
- [ ] Activer un programme (PATCH /periodic-schedules/{id}/status?status=ACTIVE)
- [ ] Tester les validations (essayer d'ajouter des assignations à un programme ACTIVE - doit échouer)

---

## 🐛 Erreurs Possibles

### "Cannot POST /api/periodic-schedules" (404)

- **Cause** : Le module n'est pas chargé
- **Solution** : Redémarrer le serveur backend

### "Department not found" (404)

- **Cause** : Le `departmentId` n'existe pas
- **Solution** : Vérifier l'ID du département avec GET /department

### "Staff not found" (404)

- **Cause** : Le `staffId` n'existe pas ou n'appartient pas au même tenant
- **Solution** : Vérifier les IDs dans la base de données

### "Validation failed" (400)

- **Cause** : Les règles métier ne sont pas respectées
  - PERMANENCE : `medecinChefId` manquant ou moins d'1 permanent
  - GARDE : `medecinChefId` manquant ou moins d'1 gardien
  - BLOC_OPERATOIRE : Pas de `blocStaffAssignments`
- **Solution** : Vérifier que tous les champs requis sont présents

### "Cannot modify schedule with status ACTIVE" (400)

- **Cause** : Tentative de modification d'un programme ACTIVE
- **Solution** : Les programmes ACTIVE ne peuvent pas être modifiés (règle métier)

---

## 📝 Notes

1. **IDs Numériques** : Les endpoints utilisent des IDs numériques (`number`), pas des UUID (`publicId`)
2. **Multi-tenancy** : Seuls les staff du même tenant peuvent être assignés
3. **Permissions** : Seuls les ADMIN_LOCAL peuvent créer/modifier/supprimer
4. **Validations** : Les règles métier sont strictes (voir tableau dans ANALYSE_NOUVEAUX_REQUIREMENTS.md)
