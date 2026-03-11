# Guide Postman - Modules Patient & Consultation

## 📋 Vue d'ensemble

Ce guide contient toutes les requêtes Postman pour tester les modules **Patient** et **Consultation** de l'API AppMed.

## 🔧 Configuration initiale

### Variables de collection
```json
{
  "base_url": "http://localhost:3000",
  "staff_token": "",
  "patient_id": "",
  "consultation_id": ""
}
```

## 🔐 1. Authentification

### Staff Login
**Endpoint:** `POST /staff/login`

```json
{
  "email": "medecin@hopital.com",
  "password": "password123"
}
```

**Script de test (sauvegarde automatique du token):**
```javascript
if (pm.response.code === 200) {
    const response = pm.response.json();
    pm.collectionVariables.set('staff_token', response.access_token);
    console.log('Token saved:', response.access_token);
}
```

## 👤 2. Gestion des Patients

### 2.1 Créer un Patient
**Endpoint:** `POST /patients`
**Headers:** `Authorization: Bearer {{staff_token}}`

```json
{
  "firstName": "Jean",
  "lastName": "Mutombo",
  "dateOfBirth": "1990-01-31",
  "gender": "male",
  "phone": "+243900000000",
  "address": "Kinshasa, RDC",
  "allergies": "Pollen, Pénicilline"
}
```

**Valeurs possibles pour `gender`:**
- `"male"` - Homme
- `"female"` - Femme  
- `"other"` - Autre

**Script de test:**
```javascript
if (pm.response.code === 201) {
    const response = pm.response.json();
    if (response.data && response.data.id) {
        pm.collectionVariables.set('patient_id', response.data.id);
        console.log('Patient ID saved:', response.data.id);
    }
}
```

### 2.2 Lister les Patients (avec pagination)
**Endpoint:** `GET /patients`
**Headers:** `Authorization: Bearer {{staff_token}}`

**Paramètres de requête:**
```
?page=1&limit=10&search=Jean&sort=DESC
```

- `page`: Numéro de page (défaut: 1)
- `limit`: Nombre de résultats par page (défaut: 10)
- `search`: Recherche par nom/prénom/sexe
- `sort`: Ordre de tri (`ASC` ou `DESC`)

### 2.3 Obtenir un Patient par ID
**Endpoint:** `GET /patients/{{patient_id}}`
**Headers:** `Authorization: Bearer {{staff_token}}`

### 2.4 Mettre à jour un Patient
**Endpoint:** `PATCH /patients/{{patient_id}}`
**Headers:** `Authorization: Bearer {{staff_token}}`

```json
{
  "phone": "+243900000001",
  "address": "Lubumbashi, RDC",
  "allergies": "Pollen, Pénicilline, Fruits de mer"
}
```

### 2.5 Transférer un Patient
**Endpoint:** `PATCH /patients/{{patient_id}}/transfer`
**Headers:** `Authorization: Bearer {{staff_token}}`

```json
{
  "targetUserId": 17,
  "message": "Transfert pour suivi spécialisé en cardiologie"
}
```

### 2.6 Archiver un Patient
**Endpoint:** `DELETE /patients/{{patient_id}}`
**Headers:** `Authorization: Bearer {{staff_token}}`

## 🩺 3. Gestion des Consultations

### 3.1 Créer une Consultation
**Endpoint:** `POST /consultations/{{patient_id}}`
**Headers:** `Authorization: Bearer {{staff_token}}`

```json
{
  "patientId": {{patient_id}},
  "departement": "Médecine Interne",
  "nomMedecin": "Dr. Mutombo",
  "plaintesPrincipales": "Fièvre persistante depuis 3 jours",
  "histoireMaladie": "Patient présente une fièvre à 39°C avec frissons",
  "antecedents": "Hypertension artérielle",
  "etatGeneral": "Patient conscient, orienté",
  "signesVitaux": "TA: 140/90, FC: 88 bpm, FR: 20/min, T°: 39°C",
  "thorax": "Murmure vésiculaire présent bilatéralement",
  "abdomen": "Souple, indolore, pas de défense"
}
```

**Valeurs possibles pour `departement`:**
- `"Médecine Interne"`
- `"Pédiatrie"`
- `"Gynéco-Obstétrique"`
- `"Chirurgie"`
- `"ORL"`
- `"Ophtalmologie"`
- `"Dermatologie"`
- `"Neurologie"`
- `"Psychiatrie"`
- `"Oncologie"`
- `"Anesthésie-Réanimation"`
- `"Stomatologie"`
- `"Dentisterie"`
- `"Kinésithérapie"`
- `"Urgences"`
- `"Autre"`

**Script de test:**
```javascript
if (pm.response.code === 201) {
    const response = pm.response.json();
    if (response.data && response.data.id) {
        pm.collectionVariables.set('consultation_id', response.data.id);
        console.log('Consultation ID saved:', response.data.id);
    }
}
```

### 3.2 Lister mes Consultations
**Endpoint:** `GET /consultations`
**Headers:** `Authorization: Bearer {{staff_token}}`

**Paramètres de requête:**
```
?page=1&limit=10&search=fièvre&isValidated=false&patientId={{patient_id}}
```

- `page`: Numéro de page
- `limit`: Nombre de résultats par page
- `search`: Recherche dans les consultations
- `isValidated`: Filtrer par statut de validation (`true`/`false`)
- `patientId`: Filtrer par patient spécifique

### 3.3 Obtenir les Examens d'une Consultation
**Endpoint:** `GET /consultations/{{consultation_id}}/examens`
**Headers:** `Authorization: Bearer {{staff_token}}`

### 3.4 Obtenir les Ordonnances d'une Consultation
**Endpoint:** `GET /consultations/{{consultation_id}}/ordonnances`
**Headers:** `Authorization: Bearer {{staff_token}}`

### 3.5 Valider une Consultation
**Endpoint:** `POST /consultations/valider/{{consultation_id}}`
**Headers:** `Authorization: Bearer {{staff_token}}`

```json
{
  "priseEnCharge": "Traitement antibiotique recommandé. Repos au lit. Contrôle dans 48h.",
  "resume": "Syndrome fébrile d'origine probablement infectieuse",
  "diagnosticsConfirmes": [
    "Syndrome fébrile",
    "Infection respiratoire haute probable"
  ],
  "signesPositifs": [
    "Fièvre à 39°C",
    "Frissons",
    "Tachycardie"
  ],
  "ordonnance": [
    {
      "nom": "Amoxicilline",
      "dosage": "500mg",
      "frequence": "3 fois par jour",
      "duree": "7 jours"
    },
    {
      "nom": "Paracétamol",
      "dosage": "1g",
      "frequence": "3 fois par jour",
      "duree": "5 jours"
    }
  ]
}
```

### 3.6 Analyser avec l'IA
**Endpoint:** `POST /consultations/{{consultation_id}}/ia`
**Headers:** `Authorization: Bearer {{staff_token}}`

### 3.7 Exporter en CSV
**Endpoint:** `GET /consultations/export.csv`
**Headers:** `Authorization: Bearer {{staff_token}}`

**Paramètres de requête:**
```
?search=fièvre&startDate=2024-01-01&endDate=2024-12-31
```

### 3.8 Exporter en PDF
**Endpoint:** `GET /consultations/{{consultation_id}}/pdf`
**Headers:** `Authorization: Bearer {{staff_token}}`

## 🧪 4. Scénarios de Test

### Workflow Complet
1. **Login Staff** → Obtient le token
2. **Créer Patient** → Sauvegarde `patient_id`
3. **Créer Consultation** → Sauvegarde `consultation_id`
4. **Valider Consultation** → Finalise le processus

### Tests de Validation

**Test de création patient avec données invalides:**
```json
{
  "firstName": "",
  "lastName": "Test",
  "dateOfBirth": "invalid-date",
  "gender": "invalid"
}
```
*Résultat attendu: 400 Bad Request*

**Test d'accès sans token:**
- Supprimer l'header `Authorization`
- *Résultat attendu: 401 Unauthorized*

## 📊 5. Codes de Réponse

### Succès
- `200` - OK (lecture, mise à jour)
- `201` - Created (création)

### Erreurs Client
- `400` - Bad Request (données invalides)
- `401` - Unauthorized (token manquant/invalide)
- `403` - Forbidden (permissions insuffisantes)
- `404` - Not Found (ressource introuvable)

### Erreurs Serveur
- `500` - Internal Server Error

## 🔍 6. Debugging

### Scripts de Test Globaux
```javascript
// Vérifier le temps de réponse
pm.test('Response time is less than 5000ms', function () {
    pm.expect(pm.response.responseTime).to.be.below(5000);
});

// Logger les erreurs
if (pm.response.code >= 400) {
    console.log('Error Response:', pm.response.text());
}
```

### Variables d'Environnement
```json
{
  "base_url_dev": "http://localhost:3000",
  "base_url_staging": "https://staging-api.appmed.com",
  "base_url_prod": "https://api.appmed.com"
}
```

## 💡 7. Conseils d'Utilisation

1. **Toujours commencer par l'authentification** pour obtenir le token
2. **Utiliser les scripts de test** pour sauvegarder automatiquement les IDs
3. **Vérifier les headers** `Authorization` sur toutes les requêtes protégées
4. **Tester différents rôles** : MEDECIN, INFIRMIER, SECRETAIRE, ADMIN_LOCAL
5. **Valider les formats de dates** : YYYY-MM-DD
6. **Tester la pagination** avec différentes valeurs de `page` et `limit`

## 🚨 8. Prérequis

- Serveur API démarré sur `http://localhost:3000`
- Base de données configurée et migrée
- Au moins un compte staff créé dans la base
- Postman ou client REST équivalent

---

**Note:** Remplacez `medecin@hopital.com` et `password123` par les vraies credentials de votre environnement de test. 