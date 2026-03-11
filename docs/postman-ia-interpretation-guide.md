# Guide Postman - Test Interprétation IA

## 🚀 Configuration de base
- **Base URL** : `http://localhost:3000`
- **Préfixe API** : `/api`

## 📋 Séquence de tests

### 1. 🔐 Connexion Utilisateur
**Méthode** : `POST`  
**URL** : `{{base_url}}/api/auth/login`  
**Headers** :
```
Content-Type: application/json
```
**Body (JSON)** :
```json
{
  "email": "dr.mutombo@hopital.com",
  "password": "MotDePasse123!"
}
```
**Script Post-response** :
```javascript
if (pm.response.code === 201) {
    const responseJson = pm.response.json();
    const token = responseJson.access_token || responseJson.data?.access_token;
    pm.environment.set("user_token", token);
    console.log("✅ Token utilisateur sauvegardé:", token);
}
```

### 2. 👨‍⚕️ Connexion Staff
**Méthode** : `POST`  
**URL** : `{{base_url}}/api/staff/login`  
**Headers** :
```
Content-Type: application/json
```
**Body (JSON)** :
```json
{
  "email": "jeanne.martin@hopital-central.com",
  "password": "MedecinPass2024!"
}
```
**Script Post-response** :
```javascript
if (pm.response.code === 201) {
    const responseJson = pm.response.json();
    const token = responseJson.access_token || responseJson.data?.access_token;
    pm.environment.set("staff_token", token);
    console.log("✅ Token staff sauvegardé:", token);
}
```

### 3. 🏥 Récupérer Patient 31
**Méthode** : `GET`  
**URL** : `{{base_url}}/api/patients/31`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
Content-Type: application/json
```
**Script Post-response** :
```javascript
if (pm.response.code === 200) {
    const responseJson = pm.response.json();
    console.log("✅ Patient trouvé:", responseJson.data);
    pm.environment.set("patient_data", JSON.stringify(responseJson.data));
}
```

### 4. 🤖 **INTERPRÉTATION IA - Route principale**
**Méthode** : `POST`  
**URL** : `{{base_url}}/api/ia/analyse-consultation`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
Content-Type: application/json
```
**Body (JSON)** :
```json
{
  "consultationId": 17
}
```
**Script Post-response** :
```javascript
if (pm.response.code === 201) {
    const responseJson = pm.response.json();
    console.log("🤖 Interprétation IA:", responseJson.data.resultatIA);
    pm.environment.set("ia_interpretation", responseJson.data.resultatIA);
}
```

### 5. 📋 Routes alternatives IA (optionnelles)

#### A. Interprétation par consultation
**Méthode** : `POST`  
**URL** : `{{base_url}}/api/consultations/17/ia`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
Content-Type: application/json
```
**Body (JSON)** :
```json
{
  "consultationId": 17
}
```

#### B. Interprétation d'examen
**Méthode** : `POST`  
**URL** : `{{base_url}}/api/ia/interpretation-examen/17`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
Content-Type: application/json
```
**Body (JSON)** :
```json
{
  "examenId": 17
}
```

#### C. IA d'examen (GET)
**Méthode** : `GET`  
**URL** : `{{base_url}}/api/examens/17/ia`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
```

### 6. 📊 Vérification des routes disponibles

#### Liste des consultations
**Méthode** : `GET`  
**URL** : `{{base_url}}/api/consultations`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
```

#### Liste des patients
**Méthode** : `GET`  
**URL** : `{{base_url}}/api/patients`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
```

#### Liste des examens
**Méthode** : `GET`  
**URL** : `{{base_url}}/api/examens`  
**Headers** :
```
Authorization: Bearer {{staff_token}}
```

## 🔧 Variables d'environnement Postman

Créez un environnement avec ces variables :

```json
{
  "base_url": "http://localhost:3000",
  "user_token": "",
  "staff_token": "",
  "patient_data": "",
  "ia_interpretation": ""
}
```

## 📝 Résultat attendu de l'IA

La route `/api/ia/analyse-consultation` devrait retourner :

```json
{
  "status": 201,
  "data": {
    "prompt": "Analyse de consultation médicale avec IA",
    "resultatIA": "## 🤖 Analyse IA - Consultation Médicale\n\n**👤 Patient:** Jean Mutombo, 35 ans\n**🏥 Département:** Médecine Interne\n**👨‍⚕️ Médecin:** Dr. Mutombo\n**📅 Date:** 29/06/2025\n\n### 📋 Plaintes Principales\nFièvre persistante depuis 3 jours\n\n### 📖 Histoire de la Maladie\nPatient présente une fièvre à 39°C avec frissons\n\n### 💓 Signes Vitaux\nTA: 140/90, FC: 88 bpm, FR: 20/min, T°: 39°C\n\n### 🔬 Examens\n⚠️ Aucun examen associé à cette consultation.\n\n### 💡 Recommandations IA\n\n- 🩺 Surveillance des paramètres vitaux\n- 📊 Suivi biologique régulier\n\n### 🚨 Alertes et Suivi\n✅ Pas d'alerte particulière détectée\n\n---\n*Analyse générée par IA médicale - 2025-06-29T17:07:21.280Z*"
  },
  "timestamp": "2025-06-29T17:07:21.283Z"
}
```

## ⚡ Ordre d'exécution recommandé

1. **Connexion Staff** (obligatoire pour les routes médicales)
2. **Récupérer Patient 31** (pour vérifier les données)
3. **Analyse IA** (route principale)
4. **Tests des routes alternatives** (optionnel)

## 🎯 Points clés

- ✅ **Route fonctionnelle** : `/api/ia/analyse-consultation`
- 🔑 **Token requis** : Staff token (pas user token)
- 📊 **Patient 31** : Jean Mutombo existe et est accessible
- 🤖 **IA active** : Génère des analyses complètes avec recommandations 