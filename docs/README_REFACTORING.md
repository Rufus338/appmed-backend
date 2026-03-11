# Refactorisation du Module Consultation - Architecture DDD

## Vue d'ensemble

Ce document décrit la refactorisation complète du module `Consultation` selon les principes de l'Architecture Domain-Driven Design (DDD). La refactorisation a été effectuée pour résoudre les problèmes de violation du principe de responsabilité unique (SRP), de méthodes trop longues, et de logique métier mélangée.

## Architecture DDD Implémentée

### 1. Domain Layer (Couche Domaine)

#### Value Objects (Objets de Valeur)
- **`ConsultationId`** : Encapsule l'identifiant d'une consultation avec validation
- **`NiveauUrgenceVO`** : Représente les niveaux d'urgence avec logique métier
- **`MetriquesQualiteVO`** : Encapsule les métriques de qualité avec calculs

#### Entities (Entités)
- **`Consultation`** : Entité principale refactorisée avec :
  - Propriétés privées avec getters publics
  - Méthodes de factory statiques (`create`, `reconstitute`)
  - Logique métier encapsulée
  - Méthodes de domaine spécifiques

#### Domain Services (Services de Domaine)
- **`MetriquesCalculatorService`** : Calcule les métriques de qualité
- **`ConsultationValidatorService`** : Valide les opérations sur les consultations

#### Repository Interface
- **`ConsultationRepository`** : Interface définissant les opérations de persistance

### 2. Application Layer (Couche Application)

#### Use Cases (Cas d'Usage)
- **`CreateConsultationUseCase`** : Création de consultation
- **`ValidateConsultationUseCase`** : Validation de consultation
- **`GetConsultationsUseCase`** : Récupération et recherche de consultations
- **`ExportConsultationUseCase`** : Export PDF/CSV
- **`DeleteConsultationUseCase`** : Suppression de consultation

#### Commands (Commandes)
- **`CreateConsultationCommand`** : Commande pour créer une consultation
- **`ValidateConsultationCommand`** : Commande pour valider une consultation
- **`ConsultationFilters`** : Filtres pour la recherche

### 3. Infrastructure Layer (Couche Infrastructure)

#### Repository Implementation
- **`ConsultationTypeOrmRepository`** : Implémentation TypeORM du repository

#### Mappers
- **`ConsultationMapper`** : Conversion entre entités domaine et ORM

### 4. Presentation Layer (Couche Présentation)

#### Controllers
- **`ConsultationController`** : API REST avec injection des use cases

#### Exception Handling
- **`ConsultationExceptionFilter`** : Gestion centralisée des exceptions
- **Custom Exceptions** : Hiérarchie d'exceptions spécifiques au domaine

## Structure des Fichiers

```
src/consultation/
├── domain/
│   ├── entities/
│   │   └── consultation.entity.ts
│   ├── value-objects/
│   │   ├── consultation-id.vo.ts
│   │   ├── niveau-urgence.vo.ts
│   │   └── metriques-qualite.vo.ts
│   ├── services/
│   │   ├── metriques-calculator.service.ts
│   │   └── consultation-validator.service.ts
│   ├── repositories/
│   │   └── consultation.repository.interface.ts
│   └── exceptions/
│       └── consultation.exceptions.ts
├── application/
│   ├── use-cases/
│   │   ├── create-consultation.use-case.ts
│   │   ├── validate-consultation.use-case.ts
│   │   ├── get-consultations.use-case.ts
│   │   ├── export-consultation.use-case.ts
│   │   └── delete-consultation.use-case.ts
│   └── dto/
│       ├── create-consultation.command.ts
│       ├── validate-consultation.command.ts
│       └── consultation-filters.ts
├── infrastructure/
│   ├── repositories/
│   │   └── consultation-typeorm.repository.ts
│   └── mappers/
│       └── consultation.mapper.ts
├── presentation/
│   ├── controllers/
│   │   └── consultation.controller.ts
│   └── filters/
│       └── consultation-exception.filter.ts
├── __tests__/
│   └── consultation.integration.spec.ts
└── consultation.module.ts
```

## Tests Unitaires

### Couverture Complète
- **Value Objects** : Tests de création, validation, égalité
- **Entities** : Tests de factory methods, méthodes de domaine
- **Domain Services** : Tests de calculs et validations
- **Use Cases** : Tests d'orchestration et gestion d'erreurs
- **Repository** : Tests de persistance et requêtes
- **Mapper** : Tests de conversion entre couches
- **Controller** : Tests d'API et mapping de réponses
- **Exception Filter** : Tests de gestion d'erreurs

### Tests d'Intégration
- **Module Integration** : Vérification de l'injection de dépendances
- **End-to-End** : Tests complets du flux de données

## Avantages de la Refactorisation

### 1. Séparation des Responsabilités
- Chaque classe a une responsabilité unique et bien définie
- Logique métier séparée de la logique d'infrastructure
- Use cases orchestrent les opérations métier

### 2. Testabilité
- Tests unitaires isolés pour chaque composant
- Mocking facilité par l'injection de dépendances
- Couverture de tests complète

### 3. Maintenabilité
- Code modulaire et facile à modifier
- Changements localisés à des composants spécifiques
- Documentation intégrée dans le code

### 4. Extensibilité
- Nouveaux use cases facilement ajoutables
- Repository pattern permet de changer de base de données
- Architecture prête pour l'évolution

### 5. Robustesse
- Gestion d'erreurs centralisée et cohérente
- Validation à plusieurs niveaux
- Logging approprié pour le debugging

## Migration depuis l'Ancien Code

### Ancien `ConsultationService`
- **Remplacé par** : Use cases spécialisés
- **Logique métier** : Déplacée vers domain services
- **Persistance** : Déplacée vers repository

### Ancien `Consultation` Entity
- **Refactorisé** : Entité domaine pure
- **Logique métier** : Déplacée vers domain services
- **Validation** : Centralisée dans validator service

### Ancien Controller
- **Simplifié** : Délégation vers use cases
- **Mapping** : Centralisé dans le controller
- **Gestion d'erreurs** : Déléguée au exception filter

## Utilisation

### Création d'une Consultation
```typescript
// Via API
POST /consultations
{
  "patientId": 1,
  "medecinId": 1,
  "plaintesPrincipales": "Douleur thoracique",
  "niveauUrgence": "ELEVEE"
}
```

### Validation d'une Consultation
```typescript
// Via API
PUT /consultations/:id/validate
{
  "diagnosticsConfirmes": ["Angine de poitrine"],
  "priseEnCharge": "Traitement médical",
  "niveauUrgence": "ELEVEE"
}
```

### Recherche de Consultations
```typescript
// Via API
GET /consultations?page=1&limit=10&search=douleur&niveauUrgence=ELEVEE
```

## Configuration du Module

Le module `ConsultationModule` configure automatiquement :
- Injection de dépendances pour tous les composants
- Repository pattern avec TypeORM
- Exception filter global
- Export des services pour utilisation externe

## Prochaines Étapes

1. **Tests E2E** : Ajouter des tests end-to-end complets
2. **Documentation API** : Améliorer la documentation Swagger
3. **Monitoring** : Ajouter des métriques de performance
4. **Cache** : Implémenter un système de cache pour les consultations fréquentes
5. **Événements** : Ajouter un système d'événements de domaine

## Conclusion

Cette refactorisation transforme le module `Consultation` d'un service monolithique en une architecture DDD robuste, testable et maintenable. L'application des principes SOLID et des patterns DDD améliore significativement la qualité du code et facilite son évolution future. 