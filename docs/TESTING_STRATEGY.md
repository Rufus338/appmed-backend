# Stratégie de Tests - AppMed Backend

## Vue d'ensemble

Cette documentation décrit la stratégie de tests complète mise en place pour l'application médicale AppMed. Notre approche garantit la qualité, la fiabilité et la sécurité du système médical à travers une pyramide de tests bien structurée.

## Architecture des Tests

```
                    🔺 Tests E2E
                   /              \
                  /    Scénarios   \
                 /    Utilisateur   \
                /____________________\
               🔺 Tests d'Intégration 🔺
              /                        \
             /    Interactions Modules   \
            /____________________________\
           🔺        Tests Unitaires      🔺
          /                                \
         /    Fonctions & Méthodes          \
        /____________________________________\
```

## Types de Tests

### 1. Tests Unitaires (Base de la pyramide)

**Objectif** : Tester chaque fonction, méthode et composant en isolation.

**Couverture** :
- Services métier
- Contrôleurs
- Utilitaires
- Validateurs
- Transformateurs de données

**Critères de qualité** :
- Couverture de code : 80% minimum
- Temps d'exécution : < 5 secondes par suite
- Isolation complète (mocks/stubs)

**Exemples** :
```typescript
// Test d'un service
describe('PatientService', () => {
  it('should create patient with valid data', () => {
    // Test de création patient
  });
  
  it('should throw error with invalid data', () => {
    // Test de validation
  });
});
```

### 2. Tests d'Intégration (Milieu de la pyramide)

**Objectif** : Tester les interactions entre modules et composants.

**Scénarios couverts** :

#### 2.1 Authentification et Staff (`auth-staff-workflow.integration.spec.ts`)
- ✅ Inscription et connexion utilisateur
- ✅ Changement de mot de passe avec historique
- ✅ Configuration et activation 2FA
- ✅ Création et gestion du personnel (admin, médecins, infirmières)
- ✅ Vérification des permissions par rôle
- ✅ Gestion des tokens (refresh, révocation)
- ✅ Sécurité et rate limiting

#### 2.2 Opérations Médicales (`medical-operations-extended.integration.spec.ts`)
- ✅ Gestion complète des ordonnances
- ✅ Workflow des actes chirurgicaux
- ✅ Examens médicaux avec validation
- ✅ Injection dans dossiers médicaux
- ✅ Cohérence des données médicales

#### 2.3 Transferts et Notifications (`notification-transfer.integration.spec.ts`)
- ✅ Demandes de transfert inter-hospitalier
- ✅ Acceptation/refus avec justifications
- ✅ Exécution des transferts avec historique
- ✅ Notifications ciblées par rôle
- ✅ Consultations inter-services

**Configuration** :
- Base de données SQLite en mémoire
- Timeout : 120 secondes
- Isolation par test
- Setup/teardown automatique

### 3. Tests End-to-End (Sommet de la pyramide)

**Objectif** : Valider les workflows complets utilisateur.

#### 3.1 Consultation Médicale (`medical-consultation.e2e-spec.ts`)
**Scénario** : Workflow consultation standard
- Patient → Consultation → Examens → Ordonnance → Dossier

#### 3.2 Workflow Hospitalier Complet (`complete-hospital-workflow.e2e-spec.ts`)
**Scénario** : Urgence STEMI avec collaboration multi-utilisateur

```mermaid
graph TD
    A[Admission Urgences] --> B[Diagnostic ECG]
    B --> C[Demande Transfert]
    C --> D[Acceptation Cardiologie]
    D --> E[Coronarographie]
    E --> F[Surveillance Infirmière]
    F --> G[Dossier Complet]
```

**Acteurs impliqués** :
- 🚑 Urgentiste : Diagnostic initial, traitement d'urgence
- ❤️ Cardiologue : Coronarographie, traitement spécialisé
- 👩‍⚕️ Infirmière : Surveillance, soins post-procédure
- 👨‍💼 Admin : Gestion, coordination, statistiques

**Points de validation** :
- ✅ Collaboration multi-utilisateur
- ✅ Transferts inter-services
- ✅ Notifications en temps réel
- ✅ Intégrité des dossiers médicaux
- ✅ Contrôles d'accès
- ✅ Audit trail complet

## Données de Test

### Patients Types
```typescript
// Patient STEMI
const stemiFpatient = {
  nom: 'Martin',
  prenom: 'Pierre',
  age: 59,
  antecedents: 'HTA, diabète, tabagisme',
  scenario: 'Urgence cardiologique'
};

// Patient routine
const routinePatient = {
  nom: 'Dupont',
  prenom: 'Jean',
  age: 45,
  scenario: 'Consultation préventive'
};
```

### Scénarios Médicaux Réalistes
- **STEMI** : Infarctus ST+ avec coronarographie urgente
- **Urgence** : AVC avec thrombolyse
- **Chirurgie** : Appendicectomie laparoscopique
- **Transfert** : Orientation spécialisée

## Métriques et Qualité

### Couverture de Code
```bash
# Objectifs par type
Tests Unitaires     : 80% minimum
Tests Intégration   : 70% minimum
Tests E2E          : 60% minimum (workflows critiques)
```

### Performance
```bash
# Temps d'exécution cibles
Tests Unitaires     : < 30 secondes
Tests Intégration   : < 5 minutes
Tests E2E          : < 15 minutes
Suite Complète     : < 20 minutes
```

### Fiabilité
- **Stabilité** : 99% de réussite sur 100 exécutions
- **Isolation** : Aucune dépendance entre tests
- **Reproductibilité** : Résultats identiques sur tous environnements

## Environnements de Test

### Local (Développement)
```bash
# Configuration rapide
npm run test:watch          # Tests unitaires en continu
npm run test:integration    # Tests d'intégration
npm run test:e2e           # Tests e2e
```

### CI/CD (Intégration Continue)
```bash
# Pipeline automatisé
./scripts/run-all-tests.sh --coverage --ci
```

**Critères de passage** :
- ✅ Tous les tests unitaires passent
- ✅ Tous les tests d'intégration passent
- ✅ Tous les tests e2e passent
- ✅ Couverture minimale atteinte
- ✅ Aucune vulnérabilité critique

### Staging (Pré-production)
- Tests e2e étendus avec données réelles anonymisées
- Tests de charge et performance
- Tests de sécurité et pénétration

## Maintenance et Évolution

### Ajout de Nouveaux Tests

1. **Identifier le niveau approprié** :
   - Logique métier → Test unitaire
   - Interaction modules → Test intégration
   - Workflow utilisateur → Test e2e

2. **Suivre les conventions** :
   ```typescript
   // Nommage des fichiers
   feature.service.spec.ts         // Unitaire
   feature-workflow.integration.spec.ts  // Intégration
   feature-journey.e2e-spec.ts     // E2E
   ```

3. **Utiliser les helpers** :
   ```typescript
   // Setup réutilisable
   await setupTestData();
   const token = await authenticateUser('doctor');
   ```

### Refactoring des Tests

**Signaux d'alerte** :
- Tests flaky (instables)
- Temps d'exécution croissant
- Duplication de code
- Maintenance difficile

**Actions** :
- Extraction de helpers communs
- Optimisation des données de test
- Parallélisation des tests
- Amélioration des assertions

## Bonnes Pratiques

### Écriture des Tests

1. **AAA Pattern** :
   ```typescript
   it('should create consultation', async () => {
     // Arrange (Given)
     const patientData = createTestPatient();
     
     // Act (When)
     const result = await consultationService.create(patientData);
     
     // Assert (Then)
     expect(result.id).toBeDefined();
     expect(result.status).toBe('CREATED');
   });
   ```

2. **Nommage descriptif** :
   ```typescript
   // ❌ Mauvais
   it('should work', () => {});
   
   // ✅ Bon
   it('should create patient with valid medical data', () => {});
   ```

3. **Isolation des tests** :
   ```typescript
   beforeEach(async () => {
     // Setup propre pour chaque test
     await cleanDatabase();
     await seedTestData();
   });
   ```

### Données de Test

1. **Factory Pattern** :
   ```typescript
   class PatientFactory {
     static create(overrides = {}) {
       return {
         nom: 'Doe',
         prenom: 'John',
         ...overrides
       };
     }
   }
   ```

2. **Builders** :
   ```typescript
   const patient = new PatientBuilder()
     .withCardiacCondition()
     .withAllergies(['Pénicilline'])
     .build();
   ```

## Outils et Technologies

### Framework de Test
- **Jest** : Runner principal
- **Supertest** : Tests HTTP
- **TypeScript** : Type safety

### Base de Données
- **SQLite** : En mémoire pour isolation
- **TypeORM** : Synchronisation automatique

### Rapports
- **Coverage** : Istanbul/NYC
- **HTML Reports** : Interface visuelle
- **CI Integration** : Badges et métriques

## Troubleshooting

### Problèmes Courants

1. **Tests lents** :
   ```bash
   # Diagnostic
   npm run test -- --verbose --detectOpenHandles
   
   # Solutions
   - Optimiser les requêtes DB
   - Paralléliser les tests
   - Réduire les timeouts
   ```

2. **Tests flaky** :
   ```bash
   # Diagnostic
   npm run test -- --runInBand --detectOpenHandles
   
   # Solutions
   - Améliorer l'isolation
   - Attendre les opérations async
   - Stabiliser les données de test
   ```

3. **Mémoire** :
   ```bash
   # Diagnostic
   npm run test -- --logHeapUsage
   
   # Solutions
   - Nettoyer les ressources
   - Limiter les workers
   - Optimiser les fixtures
   ```

## Métriques de Succès

### Indicateurs Clés (KPI)
- **Couverture globale** : > 75%
- **Temps d'exécution** : < 20 minutes
- **Taux de réussite** : > 99%
- **Détection de bugs** : > 90% avant production

### Rapports Automatiques
- Rapport quotidien de couverture
- Alertes sur dégradation performance
- Dashboard temps réel des tests
- Métriques de qualité par feature

---

## Conclusion

Cette stratégie de tests garantit :
- **Qualité** : Code robuste et fiable
- **Sécurité** : Validation des contrôles d'accès
- **Performance** : Détection précoce des régressions
- **Maintenabilité** : Tests évolutifs et documentés

L'investissement dans les tests assure la confiance nécessaire pour déployer un système médical critique en production.

*Dernière mise à jour : $(date)* 