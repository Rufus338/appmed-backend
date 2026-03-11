# Guide de Test AppMed API avec Postman

Ce guide vous explique comment tester l'API AppMed avec Postman en utilisant les collections et environnements fournis.

## 📁 Fichiers Fournis

1. **AppMed_API_Collection.postman_collection.json** - Collection complète des endpoints
2. **AppMed_Environment.postman_environment.json** - Variables d'environnement
3. **POSTMAN_TESTING_GUIDE.md** - Ce guide

## 🚀 Configuration Initiale

### 1. Importer dans Postman

1. Ouvrez Postman
2. Cliquez sur **Import**
3. Importez les deux fichiers JSON
4. Sélectionnez l'environnement "AppMed Environment"

### 2. Configurer l'URL de Base

Dans l'environnement, modifiez `baseUrl` selon votre configuration :
- **Local**: `http://localhost:3000`
- **Production**: `https://your-api-domain.com`

## 🔐 Flux d'Authentification

### Étape 1: Inscription d'un Utilisateur Principal
```json
POST /auth/signup
{
  "username": "hopital_test",
  "email": "test@hopital.com", 
  "password": "MotdePasse123!",
  "country": "CD",
  "city": "Kinshasa"
}
```

### Étape 2: Connexion Utilisateur Principal
```json
POST /auth/login
{
  "email": "test@hopital.com",
  "password": "MotdePasse123!"
}
```
🔥 **Le token sera automatiquement sauvé dans `accessToken`**

### Étape 3: Créer un Membre du Staff
```json
POST /staff/register
Headers: Authorization: Bearer {{accessToken}}
{
  "email": "medecin@hopital.com",
  "password": "MotdePasse123!",
  "firstName": "Dr. Jean", 
  "lastName": "Dupont",
  "role": "MEDECIN",
  "specialite": "Cardiologie",
  "phone": "+243900000001"
}
```

### Étape 4: Connexion Staff
```json
POST /staff/login
{
  "email": "medecin@hopital.com",
  "password": "MotdePasse123!"
}
```
🔥 **Le token sera automatiquement sauvé dans `staffToken`**

## 👤 Gestion des Patients

### Créer un Patient
```json
POST /patients
Headers: Authorization: Bearer {{staffToken}}
{
  "firstName": "Marie",
  "lastName": "Kasongo", 
  "dateOfBirth": "1985-03-15",
  "gender": "F",
  "phone": "+243900000002",
  "address": "Avenue Lumumba, Kinshasa",
  "allergies": "Pénicilline"
}
```
🔥 **L'ID du patient sera sauvé automatiquement dans `patientId`**

### Lister les Patients (avec pagination)
```
GET /patients?page=1&limit=10&search=Marie&sort=DESC
```

## 🩺 Gestion des Consultations

### Créer une Consultation
```json
POST /consultations
Headers: Authorization: Bearer {{staffToken}}
{
  "patientId": {{patientId}},
  "departementId": 1,
  "medecinId": 1,
  "plaintesPrincipales": "Douleurs abdominales",
  "histoireMaladie": "Douleurs depuis 3 jours",
  "antecedents": "Aucun antécédent particulier",
  "etatGeneral": "Bon état général", 
  "signesVitaux": "TA: 120/80, Pouls: 72",
  "abdomen": "Sensibilité épigastrique"
}
```

### Analyser avec l'IA
```
POST /consultations/{{consultationId}}/ia
```

## 💊 Gestion des Ordonnances

### Créer une Ordonnance
```json
POST /ordonnances
Headers: Authorization: Bearer {{staffToken}}
{
  "consultationId": {{consultationId}},
  "patientId": {{patientId}},
  "medicaments": [
    {
      "nom": "Paracétamol",
      "dosage": "500mg", 
      "frequence": "3 fois par jour",
      "duree": "7 jours",
      "instructions": "À prendre après les repas"
    }
  ],
  "instructions": "Repos et hydratation"
}
```

## 🔬 Gestion des Examens

### Créer un Examen
```json
POST /examens
Headers: Authorization: Bearer {{staffToken}}
{
  "consultationId": {{consultationId}},
  "patientId": {{patientId}},
  "type": "BIOLOGIE",
  "nature": "Hémogramme complet",
  "description": "Analyse sanguine complète",
  "resultats": "GB: 8000/mm3, GR: 4.5M/mm3",
  "interpretationMedicale": "Valeurs normales"
}
```

## 📋 Dossiers Médicaux

### Créer un Dossier Médical
```json
POST /dossiers-medicaux
Headers: Authorization: Bearer {{staffToken}}
{
  "patientId": {{patientId}},
  "titre": "Dossier de suivi cardiologique",
  "contenu": "Suivi régulier pour hypertension artérielle",
  "type": "SUIVI",
  "consultationId": {{consultationId}}
}
```

## 👩‍⚕️ Actions Infirmières

### Créer une Action Infirmière
```json
POST /nurse-actions
Headers: Authorization: Bearer {{staffToken}}
{
  "patientId": {{patientId}},
  "actionType": "MEDICATION",
  "description": "Administration de Paracétamol 500mg",
  "scheduledTime": "2024-01-15T10:00:00Z",
  "priority": "MEDIUM",
  "notes": "Patient réceptif au traitement"
}
```

## 📊 Exports et Rapports

### Exporter des Consultations en CSV
```
GET /consultations/export.csv
Headers: Authorization: Bearer {{staffToken}}
```

### Exporter des Ordonnances en PDF
```
GET /ordonnances/consultation/{{consultationId}}/export.pdf
Headers: Authorization: Bearer {{staffToken}}
```

### Exporter des Examens
```
GET /examens/export?format=csv
GET /examens/export?format=pdf
Headers: Authorization: Bearer {{staffToken}}
```

## 🔧 Variables Automatiques

Les variables suivantes sont automatiquement mises à jour :

- `accessToken` - Token utilisateur principal
- `staffToken` - Token du personnel médical  
- `userId` - ID de l'utilisateur connecté
- `patientId` - ID du dernier patient créé
- `consultationId` - ID de la dernière consultation créée

## 📝 Rôles et Permissions

### Rôles Disponibles
- **ADMIN_LOCAL** - Accès complet dans la structure
- **MEDECIN** - Consultations, ordonnances, examens
- **INFIRMIER** - Actions infirmières, lecture consultations
- **SECRETAIRE** - Gestion patients, lecture
- **LABO** - Gestion examens
- **PHARMACIEN** - Gestion ordonnances

### Endpoints par Rôle

| Endpoint | ADMIN | MEDECIN | INFIRMIER | SECRETAIRE | LABO | PHARMACIEN |
|----------|-------|---------|-----------|------------|------|------------|
| `/patients` | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| `/consultations` | ✅ | ✅ | 👁️ | ❌ | ❌ | ❌ |
| `/ordonnances` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `/examens` | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| `/nurse-actions` | ✅ | 👁️ | ✅ | ❌ | ❌ | ❌ |

Légende: ✅ = Accès complet, 👁️ = Lecture seule, ❌ = Pas d'accès

## 🐛 Dépannage

### Erreur 401 (Non autorisé)
- Vérifiez que le token est valide et non expiré
- Reconnectez-vous pour obtenir un nouveau token

### Erreur 403 (Accès interdit)  
- Vérifiez que votre rôle a les permissions nécessaires
- Utilisez le bon token (staff vs utilisateur)

### Erreur 404 (Non trouvé)
- Vérifiez que les IDs utilisés existent
- Assurez-vous d'avoir créé les ressources préalables

### Variables non définies
- Exécutez d'abord les requêtes de création pour définir les IDs
- Vérifiez que l'environnement "AppMed Environment" est sélectionné

## 🚦 Ordre de Test Recommandé

1. **Setup**: Inscription → Connexion utilisateur
2. **Staff**: Créer staff → Connexion staff  
3. **Patients**: Créer patient
4. **Consultations**: Créer consultation → Analyser IA
5. **Examens**: Créer examen → Analyser IA
6. **Ordonnances**: Créer ordonnance
7. **Dossiers**: Créer dossier médical
8. **Actions**: Créer action infirmière
9. **Exports**: Tester exports CSV/PDF

Cet ordre garantit que toutes les dépendances sont satisfaites ! 