# Guide des Tests Postman - Authentification Staff

## Importation de la collection

1. **Ouvrir Postman**
2. **Importer la collection** : `Staff_Authentication_Tests.postman_collection.json`
3. **Configurer les variables** :
   - `baseUrl` : `http://localhost:3000` (ou votre URL de serveur)
   - `staffToken` : sera automatiquement rempli après connexion
   - `staffId` : sera automatiquement rempli après connexion

## Prérequis

### 1. Créer un utilisateur staff dans la base de données

Avant de tester, vous devez avoir au moins un staff dans votre base de données. Voici comment en créer un :

```sql
-- Créer d'abord un utilisateur (structure)
INSERT INTO user (email, password, nom, prenom, role, isActive) 
VALUES ('hopital@test.com', 'hashed_password', 'Hôpital Test', 'Centre', 'STRUCTURE', 1);

-- Créer ensuite un staff associé à cet utilisateur
INSERT INTO staff (nom, prenom, email, password, role, userId) 
VALUES ('Admin', 'Principal', 'admin@hopital.com', 'hashed_password', 'ADMIN_LOCAL', 1);
```

**OU** utiliser le script de création via l'API (si vous avez déjà un système d'authentification pour les structures).

### 2. Démarrer votre serveur NestJS

```bash
npm run start:dev
```

## Ordre des tests recommandé

### 1. **Connexion Staff (Login)** ⭐ COMMENCER ICI
- **Endpoint** : `POST /staff/login`
- **Données** : Modifiez l'email et le mot de passe dans le body
- **Résultat attendu** : 
  ```json
  {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "staff": {
      "id": 1,
      "nom": "Admin",
      "email": "admin@hopital.com",
      "role": "ADMIN_LOCAL"
    }
  }
  ```
- **Actions automatiques** : Le token sera sauvegardé dans les variables de collection

### 2. **Lister les membres du staff**
- **Endpoint** : `GET /staff`
- **Authentification** : Utilise automatiquement le token sauvegardé
- **Résultat attendu** : Liste des membres du staff de la structure

### 3. **Créer un nouveau membre du staff**
- **Endpoint** : `POST /staff`
- **Données** : Modifiez les informations du nouveau staff
- **Rôles disponibles** :
  - `MEDECIN`
  - `SECRETAIRE`
  - `INFIRMIER`
  - `LABO`
  - `ADMIN_LOCAL`

### 4. **Modifier un membre du staff**
- **Endpoint** : `PATCH /staff/:id`
- **Note** : Remplacez `:id` par un ID valide de votre base de données

### 5. **Supprimer un membre du staff**
- **Endpoint** : `DELETE /staff/:id`
- **Note** : Remplacez `:id` par un ID valide de votre base de données

## Tests de sécurité

### 6. **Test avec token invalide**
- Vérifie que l'API rejette les tokens invalides
- **Résultat attendu** : Status 401

### 7. **Test sans token**
- Vérifie que l'API rejette les requêtes sans authentification
- **Résultat attendu** : Status 401

### 8. **Connexion avec identifiants incorrects**
- Teste la sécurité de l'endpoint de connexion
- **Résultat attendu** : Status 401

## Personnalisation des tests

### Modifier les données de test

1. **Pour la connexion** (Test 1) :
   ```json
   {
     "email": "votre.email@hopital.com",
     "password": "votre_mot_de_passe"
   }
   ```

2. **Pour créer un staff** (Test 3) :
   ```json
   {
     "nom": "Dr. Jean Dupont",
     "email": "jean.dupont@hopital.com",
     "password": "MotDePasse123",
     "role": "MEDECIN"
   }
   ```

### Modifier l'URL de base

Dans les variables de collection, changez `baseUrl` vers votre serveur :
- Local : `http://localhost:3000`
- Développement : `https://dev-api.votredomaine.com`
- Production : `https://api.votredomaine.com`

## Résultats attendus

### ✅ Tests de succès
- **Connexion** : Status 200 + token JWT
- **Opérations CRUD** : Status 200/201 + données
- **Validation automatique** : Les tests Postman valident automatiquement les réponses

### ❌ Tests d'erreur
- **Token invalide/manquant** : Status 401
- **Identifiants incorrects** : Status 401
- **Ressource non trouvée** : Status 404

## Vérification de l'indépendance

### Test d'indépendance du module auth

Pour vérifier que le staff est vraiment indépendant du module auth :

1. **Connectez-vous avec un token de structure** (module auth)
2. **Essayez d'accéder aux endpoints staff** avec ce token
3. **Résultat attendu** : Erreur 401 (le token auth ne doit pas fonctionner)

### Test avec token staff sur endpoints auth

1. **Connectez-vous en tant que staff**
2. **Essayez d'accéder aux endpoints du module auth** avec le token staff
3. **Résultat attendu** : Erreur 401 (le token staff ne doit pas fonctionner sur auth)

## Débogage

### Problèmes courants

1. **"Compte introuvable"**
   - Vérifiez que l'email existe dans la table `staff`
   - Vérifiez que le staff est associé à un `user` (structure)

2. **"Token invalide"**
   - Vérifiez que le serveur est démarré
   - Vérifiez la configuration JWT (JWT_SECRET)
   - Vérifiez que le token n'est pas expiré

3. **"Erreur 500"**
   - Vérifiez les logs du serveur
   - Vérifiez la connexion à la base de données
   - Vérifiez que toutes les dépendances sont installées

### Logs utiles

Pour voir les détails des erreurs, consultez :
- **Console du serveur NestJS**
- **Onglet "Console" de Postman** (pour les scripts de test)
- **Onglet "Test Results" de Postman**

## Automatisation

### Exécuter tous les tests

1. Sélectionnez la collection "Staff Authentication Tests"
2. Cliquez sur "Run collection"
3. Configurez l'ordre d'exécution (garder l'ordre par défaut)
4. Lancez les tests

### Tests en continu

Pour intégrer ces tests dans votre CI/CD :

```bash
# Installer Newman (runner Postman en ligne de commande)
npm install -g newman

# Exécuter la collection
newman run Staff_Authentication_Tests.postman_collection.json \
  --environment votre_environnement.json \
  --reporters cli,json
``` 