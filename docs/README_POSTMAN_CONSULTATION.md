# 🏥 Guide d'utilisation de la Collection Postman - API Consultation AppMed

## 📋 Vue d'ensemble

Cette collection Postman permet de tester tous les endpoints de l'API de consultation AppMed de manière complète et automatisée.

## 🚀 Installation et Configuration

### 1. Import de la Collection

1. Ouvrez Postman
2. Cliquez sur "Import"
3. Sélectionnez le fichier `Consultation_API_Tests.postman_collection.json`
4. La collection sera importée avec tous les tests

### 2. Configuration des Variables

#### Variables de Collection
- `baseUrl`: URL de base de l'API (défaut: `http://localhost:3000/api/consultations`)
- `authToken`: Token JWT d'authentification (sera automatiquement rempli après login)
- `consultationId`: ID de la consultation créée (sera automatiquement rempli)
- `patientId`: ID du patient (défaut: `1`)
- `medecinId`: ID du médecin (défaut: `2`)
- `departmentId`: ID du département (défaut: `1`)

#### Variables d'Environnement (Optionnel)
Créez un environnement avec ces variables pour différents environnements :

```json
{
  "baseUrl": "http://localhost:3000/api/consultations",
  "authToken": "",
  "patientId": "1",
  "medecinId": "2",
  "departmentId": "1"
}
```

## 🔐 Authentification

### Étape 1: Obtenir un Token
1. Exécutez la requête **"Login - Obtenir Token"**
2. Le token sera automatiquement sauvegardé dans les variables de collection
3. Toutes les autres requêtes utiliseront ce token

### Identifiants de Test
```json
{
  "email": "medecin@appmed.com",
  "password": "password123"
}
```

## 📝 Structure de la Collection

### 🔐 Authentification
- **Login - Obtenir Token**: Authentification et récupération du token JWT

### 📝 CRUD Consultations
- **✅ Créer Consultation**: Création d'une nouvelle consultation avec données complètes
- **📋 Lister Consultations**: Récupération paginée des consultations
- **🔍 Obtenir Consultation par ID**: Détails d'une consultation spécifique
- **✅ Valider Consultation**: Validation d'une consultation avec diagnostics
- **🗑️ Supprimer Consultation**: Suppression d'une consultation

### 📊 Requêtes Spécialisées
- **⏰ Consultations Récentes**: 5 consultations les plus récentes
- **🚨 Consultations Urgentes**: Consultations avec niveau d'urgence élevé/critique
- **📈 Compter Consultations**: Nombre total de consultations
- **📊 Métriques de Qualité**: Calcul des métriques de qualité d'une consultation

### 🔍 Filtres et Recherche
- **Filtre par Patient**: Consultations d'un patient spécifique
- **Filtre par Médecin**: Consultations d'un médecin spécifique
- **Filtre par Département**: Consultations d'un département
- **Filtre par Niveau d'Urgence**: Consultations par niveau d'urgence
- **Filtre par Date**: Consultations dans une période donnée
- **Recherche par Mot-clé**: Recherche textuelle
- **Filtres Combinés**: Combinaison de plusieurs filtres

### 📄 Export
- **📄 Exporter PDF**: Export d'une consultation en PDF
- **📊 Exporter CSV**: Export de consultations en CSV avec filtres

### ❌ Tests d'Erreurs
- **❌ Données Invalides**: Test avec données invalides
- **❌ Non Autorisé**: Test sans authentification
- **❌ Non Trouvé**: Test avec ID inexistant
- **❌ Validation Échouée**: Test de validation avec données invalides
- **❌ Token Invalide**: Test avec token invalide

### ⚡ Tests de Performance
- **Test de Charge - Lister Consultations**: Test de performance pour la liste
- **Test de Charge - Recherche**: Test de performance pour la recherche

## 🧪 Exécution des Tests

### Test Manuel
1. Sélectionnez une requête dans la collection
2. Cliquez sur "Send"
3. Vérifiez les résultats dans l'onglet "Test Results"

### Test Automatisé
1. Cliquez sur "Run collection"
2. Sélectionnez la collection "AppMed Consultation API - Tests Complets"
3. Configurez les options :
   - **Iterations**: Nombre de fois à exécuter chaque requête
   - **Delay**: Délai entre les requêtes (ms)
4. Cliquez sur "Run"

### Ordre Recommandé
1. **Login - Obtenir Token**
2. **✅ Créer Consultation**
3. **📋 Lister Consultations**
4. **🔍 Obtenir Consultation par ID**
5. **📊 Métriques de Qualité**
6. **✅ Valider Consultation**
7. **📄 Exporter PDF**
8. **📊 Exporter CSV**
9. **🗑️ Supprimer Consultation**

## 📊 Données de Test

### Consultation Complète
La requête "Créer Consultation" utilise des données médicales réalistes :
- **Patient**: Syndrome coronarien aigu
- **Signes vitaux**: TA 160/95, FC 110/min, Temp 37.2°C
- **Examen clinique**: Structuré et détaillé
- **Analyse clinique**: Diagnostics différentiels complets
- **Plan de traitement**: Protocole médical standard

### Filtres Disponibles
- `page`: Numéro de page (défaut: 1)
- `limit`: Nombre d'éléments par page (défaut: 10)
- `search`: Recherche textuelle
- `dateDebut`: Date de début (format: YYYY-MM-DD)
- `dateFin`: Date de fin (format: YYYY-MM-DD)
- `patientId`: ID du patient
- `medecinId`: ID du médecin
- `departmentId`: ID du département
- `niveauUrgence`: FAIBLE, MODEREE, ELEVEE, CRITIQUE

## 🔍 Tests Automatisés

### Tests Globaux
Chaque requête exécute automatiquement :
- Vérification du code de statut HTTP
- Vérification du temps de réponse (< 5s)
- Vérification des en-têtes requis

### Tests Spécifiques
Chaque endpoint a ses propres tests :
- **Création**: Vérification de l'ID généré, des métriques de qualité
- **Liste**: Vérification de la pagination, structure des données
- **Validation**: Vérification du statut validé, diagnostics confirmés
- **Export**: Vérification du type de contenu, nom de fichier

## 🚨 Gestion des Erreurs

### Codes d'Erreur Testés
- **400**: Données invalides
- **401**: Non autorisé
- **404**: Ressource non trouvée
- **429**: Trop de requêtes (rate limiting)

### Messages d'Erreur
Les tests vérifient que les réponses d'erreur contiennent :
- Un message d'erreur explicite
- Un code d'erreur approprié
- Des détails sur l'erreur si nécessaire

## ⚡ Performance

### Seuils de Performance
- **Temps de réponse acceptable**: < 2s
- **Temps de réponse rapide**: < 1s
- **Recherche rapide**: < 1.5s

### Tests de Charge
- Liste de 100 consultations
- Recherche avec 50 résultats
- Export de données

## 🔧 Personnalisation

### Modification des Variables
1. Ouvrez la collection
2. Cliquez sur "Variables"
3. Modifiez les valeurs selon votre environnement

### Ajout de Tests
1. Sélectionnez une requête
2. Onglet "Tests"
3. Ajoutez vos tests JavaScript

### Nouveaux Endpoints
1. Créez une nouvelle requête
2. Configurez l'URL et la méthode
3. Ajoutez les tests appropriés

## 📈 Monitoring

### Métriques Collectées
- Temps de réponse
- Taux de succès
- Codes d'erreur
- Performance des exports

### Rapports
Postman génère automatiquement des rapports avec :
- Résumé des tests
- Graphiques de performance
- Détails des erreurs

## 🛠️ Dépannage

### Problèmes Courants

#### Token d'authentification expiré
```
Erreur: 401 Unauthorized
Solution: Réexécuter "Login - Obtenir Token"
```

#### Consultation non trouvée
```
Erreur: 404 Not Found
Solution: Vérifier que consultationId est correct
```

#### Données invalides
```
Erreur: 400 Bad Request
Solution: Vérifier le format des données dans le body
```

#### Rate limiting
```
Erreur: 429 Too Many Requests
Solution: Attendre et réessayer
```

### Logs de Debug
Activez les logs dans Postman :
1. View → Show Postman Console
2. Les logs apparaissent dans la console

## 📚 Ressources

### Documentation API
- Swagger UI: `http://localhost:3000/api/docs`
- OpenAPI Spec: `http://localhost:3000/api-json`

### Support
- Issues: GitHub repository
- Documentation: README du projet
- Tests unitaires: `src/consultation/**/*.spec.ts`

## 🎯 Bonnes Pratiques

### Sécurité
- Ne jamais commiter de tokens dans le code
- Utiliser des variables d'environnement
- Tester les cas d'erreur d'authentification

### Performance
- Tester avec des volumes réalistes
- Surveiller les temps de réponse
- Tester les exports avec de gros volumes

### Qualité
- Exécuter tous les tests avant déploiement
- Vérifier les métriques de qualité
- Tester les cas limites

---

**Note**: Cette collection est conçue pour fonctionner avec l'API AppMed version 2.0.0. Assurez-vous que votre backend est à jour. 