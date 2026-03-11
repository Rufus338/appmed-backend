# 🧪 Test de Création d'un Pharmacien

## ✅ Modifications Effectuées

### 1. DTOs mis à jour
- ✅ `create-staff.dto.ts` : Validation `numeroOrdre` inclut maintenant `PHARMACIEN`
- ✅ `update-staff.dto.ts` : Validation `numeroOrdre` inclut maintenant `PHARMACIEN`
- ✅ Messages d'erreur mis à jour pour inclure `PHARMACIEN`

### 2. Service Staff
- ✅ `staff.service.ts` : Toutes les validations `numeroOrdre` incluent `PHARMACIEN`

### 3. Entité Staff
- ✅ `staff.entity.ts` : Contrainte `CHK_STAFF_NUMERO_ORDRE` inclut `PHARMACIEN`
- ✅ Méthodes utilitaires mises à jour (`canDispense()`, `canManageStock()`, `canAccessPatientData()`)

### 4. Migration
- ✅ Migration exécutée : `UpdateStaffNumeroOrdreConstraint1763628091561`

## 🚀 Instructions de Test

### Étape 1 : Démarrer le serveur
```bash
npm run start:dev
```

### Étape 2 : Exécuter le script de test
```powershell
.\test-create-pharmacien.ps1
```

### Étape 3 : Test manuel via Swagger
1. Ouvrir : `http://localhost:3000/api/docs`
2. Cliquer sur `POST /api/staff/register`
3. Cliquer sur "Authorize" et coller le token :
   ```
   eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJ1c2VySWQiOjEsInJvbGUiOiJBRE1JTl9MT0NBTCIsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2MzYyODQwNSwiZXhwIjoxNzYzNjMyMDA1LCJqdGkiOiI0OTEyOTlmZS1lODFlLTRmMjEtOGU5Ni00NTkyNzA5MjdkN2QifQ.MUDD40rZ4lomYH47sIo5pae_wzOyj6DRu91U3Wz7bN8
   ```
4. Utiliser le payload suivant :
```json
{
  "nom": "Pharmacien Test",
  "prenom": "Jean",
  "email": "pharmacien.test@example.com",
  "password": "Pharmacien123!",
  "telephone": "+243900000001",
  "positionTitle": "Pharmacien Principal",
  "matricule": "PHARM-001",
  "role": "PHARMACIEN",
  "numeroOrdre": "ORD-PHARM-12345"
}
```

## ✅ Résultats Attendus

### Succès (201 Created)
```json
{
  "message": "Staff créé avec succès",
  "data": {
    "id": <nouvel_id>,
    "nom": "Pharmacien Test",
    "prenom": "Jean",
    "email": "pharmacien.test@example.com",
    "role": "PHARMACIEN",
    "numeroOrdre": "ORD-PHARM-12345",
    "matricule": "PHARM-001",
    "positionTitle": "Pharmacien Principal",
    "telephone": "+243900000001",
    "isActive": true,
    "createdAt": "2024-..."
  }
}
```

### Erreurs Possibles

#### 400 Bad Request - Numéro d'ordre manquant
```json
{
  "statusCode": 400,
  "message": "Le numéro d'ordre est obligatoire pour les médecins, infirmiers et pharmaciens"
}
```

#### 409 Conflict - Email/Matricule déjà utilisé
```json
{
  "statusCode": 409,
  "message": "Email ou matricule déjà utilisé dans cette structure"
}
```

## 🔍 Vérifications Post-Création

1. **Vérifier dans la base de données** :
```sql
SELECT id, nom, prenom, email, role, "numeroOrdre", "isActive"
FROM staff
WHERE role = 'PHARMACIEN';
```

2. **Tester la connexion du pharmacien** :
```bash
POST /api/staff/login
{
  "email": "pharmacien.test@example.com",
  "password": "Pharmacien123!"
}
```

3. **Tester les permissions** :
   - Accès aux endpoints Pharmacie
   - Accès aux endpoints Facturation (lecture + génération factures)
   - Accès aux ordonnances (lecture)
   - Accès aux consultations (lecture)

## 📝 Notes

- Le token fourni expire le : `2024-11-20 11:33:25` (vérifier la validité)
- Le `numeroOrdre` est obligatoire pour `PHARMACIEN` (comme pour `MEDECIN` et `INFIRMIER`)
- L'email doit être unique dans la structure (user_id)

