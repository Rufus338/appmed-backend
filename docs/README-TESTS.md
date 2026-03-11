# 🧪 Tests Automatisés API AppMed Backend

Ce dossier contient un système complet de tests automatisés pour l'API AppMed Backend.

## 📋 Vue d'ensemble

Le système de tests couvre tous les endpoints de l'API avec différents niveaux d'authentification :

- **Médecin** : Tests des routes métier principales
- **Infirmier** : Tests des routes spécifiques aux soins infirmiers
- **Admin** : Tests des routes de santé et monitoring

## 🚀 Démarrage Rapide

### Option 1 : Script PowerShell Automatisé (Recommandé)

```powershell
# Dans le dossier backend
.\run-api-tests.ps1
```

Ce script :
- ✅ Vérifie les prérequis
- ✅ Installe les dépendances
- ✅ Démarre le serveur automatiquement
- ✅ Exécute tous les tests
- ✅ Génère un rapport détaillé

### Option 2 : Manuel

```bash
# 1. Démarrer le serveur
npm run start:dev

# 2. Dans un autre terminal, installer les dépendances de test
npm install

# 3. Exécuter les tests
npx ts-node test-api-routes.ts
```

## 📁 Structure des Fichiers

```
appmed-backend/
├── test-api-routes.ts          # Script principal de tests
├── test-package.json           # Dépendances pour les tests
├── run-api-tests.ps1          # Script PowerShell automatisé
└── README-TESTS.md            # Ce fichier
```

## 🔧 Configuration

### Variables d'Environnement

Le script utilise les configurations suivantes :

```typescript
const BASE_URL = 'http://localhost:3000/api';
const TEST_TIMEOUT = 10000; // 10 secondes
```

### Comptes de Test

Le script utilise automatiquement ces comptes :

#### Médecin (Staff)
- **Email** : `admin_local_27@example.com`
- **Mot de passe** : `Password123!`
- **Rôle** : `ADMIN_LOCAL`

#### Infirmier (Staff)
- **Email** : `n.infirmier@hopital.com`
- **Mot de passe** : `NursePass2024!`
- **Rôle** : `INFIRMIER`

#### Admin (User)
- **Email** : `admin@hopital.com`
- **Mot de passe** : `AdminSecurePass2025!`
- **Rôle** : `ADMIN`

## 🧪 Modules Testés

### 1. Authentification
- ✅ Connexion unifiée (`/auth/unified-login`)
- ✅ Inscription (`/auth/signup`)
- ✅ Connexion staff (`/staff/login`)
- ✅ Création staff (`/staff/register`)

### 2. Routes Métier (Médecin)
- ✅ **Patients** (`/patients`)
  - GET, POST, filtres, pagination
- ✅ **Queue** (`/queue`)
  - GET, POST, statuts
- ✅ **Waiting Queue** (`/waiting-queue`)
  - GET, POST, gestion des priorités
- ✅ **Consultations** (`/consultations`)
  - GET, POST, filtres avancés
- ✅ **Examens** (`/examens`)
  - GET, POST, validation, IA
- ✅ **Ordonnances** (`/ordonnances`)
  - GET, POST, prescriptions
- ✅ **Hospitalisations** (`/hospitalizations`)
  - GET, POST, suivi
- ✅ **Dossier Médical** (`/dossier-medical`)
  - GET, consultation
- ✅ **Acte Chirurgical** (`/acte-chirurgical`)
  - GET, POST, programmation
- ✅ **Message Interstructure** (`/transfers`)
  - GET, POST, transferts
- ✅ **IA** (`/ia`)
  - GET, POST, analyse

### 3. Routes Spécialisées
- ✅ **Nurse** (`/nurse-*`) - Infirmier
- ✅ **Health** (`/health`) - Admin
- ✅ **Staff** (`/staff`) - Gestion
- ✅ **Dashboard** (`/dashboard`) - Statistiques
- ✅ **Department** (`/department`) - Services
- ✅ **Countries** (`/countries`) - Public

## 📊 Rapport de Tests

Le script génère un rapport détaillé incluant :

```
📋 RAPPORT FINAL DES TESTS
==================================================
Total des tests: 85
✅ Succès: 78
❌ Échecs: 7
📊 Taux de succès: 91.8%

❌ TESTS EN ÉCHEC:
   POST /patients - 400: Validation failed
   GET /examens/999 - 404: Not found

✅ TESTS RÉUSSIS:
   GET /patients - 200
   POST /consultations - 201
   ...
```

## 🔍 Détails des Tests

### Authentification et Tokens

Le script gère automatiquement 3 types de tokens :

1. **Staff Token** (Médecin) : Pour les routes métier
2. **Nurse Token** (Infirmier) : Pour les routes infirmières
3. **Admin Token** (Admin) : Pour les routes de santé

### Gestion des Erreurs

Le script capture et reporte :
- ✅ Codes de statut HTTP
- ✅ Messages d'erreur détaillés
- ✅ Timeouts et erreurs réseau
- ✅ Erreurs de validation

### Assertions Automatiques

Chaque test vérifie :
- ✅ Statut HTTP approprié (200, 201, 400, 401, 403, 404)
- ✅ Structure de réponse valide
- ✅ Permissions d'accès selon le rôle
- ✅ Validation des données

## 🛠️ Personnalisation

### Ajouter de Nouveaux Tests

```typescript
// Dans test-api-routes.ts
async testNouveauModule(): Promise<void> {
  console.log('🆕 Test du nouveau module...');
  
  const endpoints = [
    { method: 'GET', endpoint: '/nouveau-module' },
    { method: 'POST', endpoint: '/nouveau-module', data: {...} },
  ];

  for (const ep of endpoints) {
    const result = await this.makeRequest(
      ep.method,
      ep.endpoint,
      ep.data,
      { Authorization: `Bearer ${this.staffToken}` }
    );
    this.results.push(result);
  }
}
```

### Modifier les Comptes de Test

```typescript
// Dans test-api-routes.ts
const loginData = {
  email: 'votre.email@example.com',
  password: 'VotreMotDePasse123!'
};
```

### Ajouter de Nouvelles Assertions

```typescript
// Vérification personnalisée
if (result.success) {
  // Vérifier la structure de la réponse
  if (result.response?.data) {
    console.log('✅ Structure de réponse valide');
  }
  
  // Vérifier les permissions
  if (result.status === 403) {
    console.log('✅ Permissions correctement refusées');
  }
}
```

## 🚨 Dépannage

### Erreurs Communes

#### 1. Serveur Non Accessible
```
❌ Serveur non accessible à http://localhost:3000/api
```
**Solution** : Vérifiez que le serveur est démarré avec `npm run start:dev`

#### 2. Erreur d'Authentification
```
❌ Échec de la connexion du médecin
```
**Solution** : Vérifiez les identifiants dans le script ou créez le compte

#### 3. Dépendances Manquantes
```
❌ ts-node n'est pas installé
```
**Solution** : `npm install -g ts-node typescript`

#### 4. Erreurs de Validation
```
❌ POST /patients - 400: Validation failed
```
**Solution** : Vérifiez les données de test dans le script

### Logs Détaillés

Le script affiche des logs colorés :
- 🔐 **Bleu** : Authentification
- 🧪 **Jaune** : Tests en cours
- ✅ **Vert** : Succès
- ❌ **Rouge** : Erreurs
- 📊 **Cyan** : Rapports

## 📈 Métriques de Qualité

Le système de tests permet de mesurer :

- **Couverture API** : Tous les endpoints testés
- **Stabilité** : Taux de succès des tests
- **Performance** : Temps de réponse des endpoints
- **Sécurité** : Validation des permissions
- **Validation** : Intégrité des données

## 🤝 Contribution

Pour ajouter de nouveaux tests :

1. Identifiez le module à tester
2. Ajoutez la méthode de test dans `test-api-routes.ts`
3. Définissez les endpoints et données de test
4. Ajoutez l'appel dans `runAllTests()`
5. Testez et validez

## 📞 Support

En cas de problème :
1. Consultez les logs détaillés
2. Vérifiez la configuration
3. Testez manuellement les endpoints
4. Consultez la documentation de l'API

---

**Développé par l'équipe AppMed** 🏥 