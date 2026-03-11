# 🏥 Guide Simple - Tests API Consultation AppMed

## 📋 Comment Utiliser Postman

### 1. Installation
- Téléchargez Postman depuis [postman.com](https://www.postman.com/downloads/)
- Créez un compte gratuit
- Ouvrez Postman

### 2. Créer une Collection
1. Cliquez sur "New" → "Collection"
2. Nommez-la "AppMed Consultation API"
3. Cliquez sur "Create"

## 🔐 Étape 1: Authentification

### Login - Obtenir Token
**Méthode:** POST  
**URL:** `http://localhost:3000/api/auth/login`  
**Headers:**
```
Content-Type: application/json
```
**Body (raw JSON):**
```json
{
  "email": "medecin@appmed.com",
  "password": "password123"
}
```

**Copiez le token de la réponse** (champ `access_token`)

## 📝 Étape 2: Tests CRUD

### 1. Créer une Consultation
**Méthode:** POST  
**URL:** `http://localhost:3000/api/consultations`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
Content-Type: application/json
```
**Body (raw JSON):**
```json
{
  "patientId": 1,
  "medecinId": 2,
  "departmentId": 1,
  "plaintesPrincipales": "Douleur thoracique intense depuis 2 heures",
  "histoireMaladie": "Douleur thoracique rétrosternale, irradiant vers le bras gauche",
  "antecedents": "Hypertension artérielle, diabète type 2",
  "etatGeneral": "Patient conscient, orienté, anxieux",
  "signesVitaux": "TA: 160/95 mmHg, FC: 110/min, Temp: 37.2°C",
  "niveauUrgence": "ELEVEE",
  "planTraitement": "Aspirine 250mg IV, consultation cardiologue"
}
```

### 2. Lister les Consultations
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?page=1&limit=10`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### 3. Obtenir une Consultation par ID
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/1`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### 4. Valider une Consultation
**Méthode:** PUT  
**URL:** `http://localhost:3000/api/consultations/1/validate`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
Content-Type: application/json
```
**Body (raw JSON):**
```json
{
  "diagnosticsConfirmes": ["Syndrome coronarien aigu", "Angor instable"],
  "planTraitement": "Aspirine 100mg/j, consultation cardiologue dans 48h"
}
```

### 5. Supprimer une Consultation
**Méthode:** DELETE  
**URL:** `http://localhost:3000/api/consultations/1`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

## 📊 Étape 3: Requêtes Spécialisées

### Consultations Récentes
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/recent?limit=5`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Consultations Urgentes
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/urgent`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Compter les Consultations
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/count`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Métriques de Qualité
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/1/quality-metrics`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

## 🔍 Étape 4: Filtres et Recherche

### Filtre par Patient
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?patientId=1`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Filtre par Médecin
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?medecinId=2`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Filtre par Département
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?departmentId=1`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Filtre par Niveau d'Urgence
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?niveauUrgence=ELEVEE`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Recherche par Mot-clé
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?search=douleur`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Filtres Combinés
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations?departmentId=1&niveauUrgence=ELEVEE&limit=5`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

## 📄 Étape 5: Export

### Export PDF
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/1/export/pdf`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

### Export CSV
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/export/csv?dateDebut=2024-01-01&dateFin=2024-12-31`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

## ❌ Étape 6: Tests d'Erreurs

### Test Données Invalides
**Méthode:** POST  
**URL:** `http://localhost:3000/api/consultations`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
Content-Type: application/json
```
**Body (raw JSON):**
```json
{
  "patientId": "invalid",
  "medecinId": "invalid",
  "plaintesPrincipales": ""
}
```

### Test Non Autorisé
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations`  
**Headers:** (aucun header d'autorisation)

### Test Consultation Inexistante
**Méthode:** GET  
**URL:** `http://localhost:3000/api/consultations/999999`  
**Headers:**
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

## 🎯 Guide d'Utilisation Simple

### 1. Ouvrir Postman
- Lancez Postman
- Créez une nouvelle requête

### 2. Configurer l'Authentification
- Copiez la requête de login
- Remplacez `VOTRE_TOKEN_ICI` par le token reçu
- Sauvegardez le token pour les autres requêtes

### 3. Tester les Endpoints
- Copiez chaque requête une par une
- Remplacez les IDs (1, 2, etc.) par vos vraies données
- Vérifiez les réponses

### 4. Ordre Recommandé
1. Login
2. Créer consultation
3. Lister consultations
4. Obtenir consultation par ID
5. Valider consultation
6. Export PDF/CSV
7. Supprimer consultation

## 🔧 Variables Postman (Optionnel)

### Créer des Variables
1. Cliquez sur l'icône "Variables" (œil)
2. Ajoutez ces variables :
   - `baseUrl`: `http://localhost:3000/api/consultations`
   - `token`: Votre token JWT
   - `consultationId`: ID de la consultation créée

### Utiliser les Variables
- URL: `{{baseUrl}}/{{consultationId}}`
- Header: `Bearer {{token}}`

## 📊 Vérification des Réponses

### Réponse Succès (200/201)
```json
{
  "message": "Consultation créée avec succès",
  "consultation": {
    "id": 1,
    "patient": {...},
    "medecin": {...},
    "plaintesPrincipales": "...",
    "isValidated": false
  }
}
```

### Réponse Erreur (400/401/404)
```json
{
  "message": "Données invalides",
  "error": "VALIDATION_ERROR",
  "details": [...]
}
```

## 🚨 Codes d'Erreur

- **200**: Succès
- **201**: Créé avec succès
- **400**: Données invalides
- **401**: Non autorisé (token manquant/invalide)
- **404**: Non trouvé
- **429**: Trop de requêtes

## 💡 Conseils

1. **Sauvegardez votre token** après le login
2. **Remplacez les IDs** par vos vraies données
3. **Vérifiez les réponses** pour comprendre les erreurs
4. **Testez les cas d'erreur** pour valider la robustesse
5. **Utilisez les variables** pour simplifier les tests

## 🆘 Dépannage

### Token expiré
- Réexécutez la requête de login
- Remplacez le token dans les autres requêtes

### Erreur 404
- Vérifiez que l'ID existe
- Vérifiez l'URL

### Erreur 401
- Vérifiez que le token est correct
- Vérifiez le format: `Bearer VOTRE_TOKEN`

### Erreur 400
- Vérifiez le format JSON
- Vérifiez les champs requis

---

**Note:** Remplacez `localhost:3000` par l'URL de votre serveur si différent. 