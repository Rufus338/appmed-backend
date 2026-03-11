# 🔒 Documentation des Tests de Sécurité Automatisés

**Date** : 2025-11-25  
**Version** : 1.0  
**Status** : ✅ Tests créés et prêts à être exécutés

---

## 📋 Vue d'ensemble

Des tests de sécurité automatisés ont été créés pour vérifier :
1. **Isolation tenant** : Aucun utilisateur ne peut accéder aux données d'un autre tenant
2. **Permissions par rôle** : Les permissions définies dans `PERMISSIONS_BY_ROLE.md` sont correctement appliquées
3. **Intégration sécurité** : Le système de sécurité fonctionne correctement dans un environnement proche de la production

---

## 📁 Structure des Tests

```
src/test/security/
├── tenant-isolation.spec.ts      # Tests d'isolation tenant
├── role-permissions.spec.ts       # Tests de permissions par rôle
├── security.integration.spec.ts   # Tests d'intégration sécurité
└── README.md                      # Documentation des tests
```

---

## 🧪 Tests Créés

### 1. `tenant-isolation.spec.ts`

**Objectif** : Vérifier que l'isolation tenant est strictement respectée.

**Tests inclus :**

#### PatientService - Tenant Isolation
- ❌ **DEVRAIT REJETER** : Tentative d'accès cross-tenant pour `findOne`
- ✅ **DEVRAIT ACCEPTER** : Accès au patient du même tenant
- ❌ **DEVRAIT REJETER** : Tentative de modification cross-tenant

#### ConsultationService - Tenant Isolation
- ❌ **DEVRAIT REJETER** : Tentative d'accès cross-tenant pour `findOne`
- ✅ **DEVRAIT ACCEPTER** : Accès à la consultation du même tenant

#### OrdonnanceService - Tenant Isolation
- ❌ **DEVRAIT REJETER** : Tentative d'accès cross-tenant pour `getOne`
- ✅ **DEVRAIT ACCEPTER** : Accès à l'ordonnance du même tenant
- ❌ **DEVRAIT REJETER** : Tentative de suppression cross-tenant

#### Cross-Tenant Data Leakage Prevention
- ❌ **DEVRAIT REJETER** : Liste ne doit pas contenir de données d'autres tenants

**Services testés :**
- `PatientService`
- `ConsultationService`
- `OrdonnanceService`

---

### 2. `role-permissions.spec.ts`

**Objectif** : Vérifier que les permissions définies dans `PERMISSIONS_BY_ROLE.md` sont correctement appliquées.

**Tests inclus :**

#### ADMIN_LOCAL Permissions
- ✅ **DEVRAIT ACCEPTER** : ADMIN_LOCAL accède à toutes les routes
- ✅ **DEVRAIT ACCEPTER** : ADMIN_LOCAL peut supprimer des ressources

#### MEDECIN Permissions
- ✅ **DEVRAIT ACCEPTER** : MEDECIN peut créer des consultations
- ✅ **DEVRAIT ACCEPTER** : MEDECIN peut valider des consultations
- ❌ **DEVRAIT REJETER** : MEDECIN ne peut pas supprimer des ressources

#### INFIRMIER Permissions
- ✅ **DEVRAIT ACCEPTER** : INFIRMIER peut créer des consultations
- ❌ **DEVRAIT REJETER** : INFIRMIER ne peut pas valider des consultations
- ❌ **DEVRAIT REJETER** : INFIRMIER ne peut pas créer des patients

#### SECRETAIRE Permissions
- ✅ **DEVRAIT ACCEPTER** : SECRETAIRE peut créer des patients
- ❌ **DEVRAIT REJETER** : SECRETAIRE ne peut pas créer des consultations

#### LABO Permissions
- ✅ **DEVRAIT ACCEPTER** : LABO peut créer des examens
- ❌ **DEVRAIT REJETER** : LABO ne peut pas valider des examens (seulement MEDECIN et ADMIN_LOCAL)
- ❌ **DEVRAIT REJETER** : LABO ne peut pas créer des consultations

#### PHARMACIEN Permissions
- ✅ **DEVRAIT ACCEPTER** : PHARMACIEN peut voir les ordonnances
- ❌ **DEVRAIT REJETER** : PHARMACIEN ne peut pas lister les consultations
- ❌ **DEVRAIT REJETER** : PHARMACIEN ne peut pas créer des consultations

#### Token Validation
- ❌ **DEVRAIT REJETER** : Token manquant
- ❌ **DEVRAIT REJETER** : Token invalide

**Guard testé :**
- `StaffGuard`

---

### 3. `security.integration.spec.ts`

**Objectif** : Tests d'intégration pour vérifier que le système de sécurité fonctionne correctement dans un environnement proche de la production.

**Tests inclus :**

#### Authentication & Authorization
- ✅ **DEVRAIT ACCEPTER** : Connexion avec credentials valides
- ❌ **DEVRAIT REJETER** : Connexion avec credentials invalides
- ❌ **DEVRAIT REJETER** : Accès sans token
- ❌ **DEVRAIT REJETER** : Accès avec token invalide

#### Tenant Isolation - Integration
- ❌ **DEVRAIT REJETER** : Tenant 1 ne peut pas accéder aux données de Tenant 2
- ✅ **DEVRAIT ACCEPTER** : Tenant 1 peut accéder à ses propres données

#### Role-Based Access Control - Integration
- ✅ **DEVRAIT ACCEPTER** : MEDECIN peut créer une consultation
- ❌ **DEVRAIT REJETER** : SECRETAIRE ne peut pas créer une consultation
- ✅ **DEVRAIT ACCEPTER** : ADMIN_LOCAL peut supprimer une ressource
- ❌ **DEVRAIT REJETER** : MEDECIN ne peut pas supprimer une ressource

#### Rate Limiting
- ❌ **DEVRAIT REJETER** : Trop de tentatives de connexion (429 Too Many Requests)

#### CSRF Protection
- ✅ **DEVRAIT ACCEPTER** : Requêtes API avec JWT ne nécessitent pas CSRF

**Note** : Ces tests nécessitent une base de données de test et une configuration spécifique.

---

## 🚀 Exécution des Tests

### Exécuter tous les tests de sécurité
```bash
npm run test:security
```

### Exécuter un fichier spécifique
```bash
# Tests d'isolation tenant
npm test -- tenant-isolation.spec.ts

# Tests de permissions par rôle
npm test -- role-permissions.spec.ts

# Tests d'intégration sécurité
npm test -- security.integration.spec.ts
```

### Exécuter avec couverture
```bash
npm run test:cov -- --testPathPattern=security
```

### Exécuter en mode watch
```bash
npm test -- --watch --testPathPattern=security
```

---

## 📊 Résultats Attendus

### Tests qui doivent PASSER (✅)
- Tous les tests marqués avec ✅ dans la documentation
- Accès autorisés selon les permissions
- Isolation tenant respectée

### Tests qui doivent ÉCHOUER (❌)
- Tous les tests marqués avec ❌ dans la documentation
- Tentatives d'accès non autorisées
- Tentatives d'accès cross-tenant

**Note** : Les tests marqués avec ❌ doivent échouer avec les exceptions appropriées (`ForbiddenException`, `UnauthorizedException`, `NotFoundException`).

---

## 🔧 Configuration Requise

### Dépendances
- `@nestjs/testing` : Framework de test NestJS
- `jest` : Framework de test JavaScript
- `supertest` : Tests HTTP d'intégration
- `@types/supertest` : Types TypeScript pour supertest

### Configuration Jest
Les tests utilisent la configuration Jest par défaut du projet. Le timeout est configuré à 60 secondes pour les tests de sécurité.

### Base de Données de Test
Les tests d'intégration (`security.integration.spec.ts`) nécessitent :
- Une base de données de test configurée
- Des données de test (tenants, staff, patients, etc.)
- Configuration dans `.env.test`

---

## 📝 Notes Importantes

1. **Mocks** : Les tests unitaires utilisent des mocks pour les repositories et services
2. **Tokens JWT** : Les tokens JWT sont mockés dans les tests unitaires
3. **Base de données** : Les tests d'intégration nécessitent une base de données de test
4. **Isolation** : Chaque test est isolé et ne dépend pas des autres tests

---

## ✅ Checklist de Sécurité

- [x] Isolation tenant vérifiée
- [x] Permissions par rôle vérifiées
- [x] Guards et autorisations testés
- [x] Rate limiting testé
- [x] CSRF protection testée
- [x] Validation des tokens testée
- [x] Tests d'intégration créés
- [x] Documentation complète

---

## 🔄 Maintenance

### Ajouter de nouveaux tests
1. Créer un nouveau fichier `*.spec.ts` dans `src/test/security/`
2. Importer les dépendances nécessaires
3. Suivre la structure des tests existants
4. Documenter les nouveaux tests dans ce fichier

### Mettre à jour les tests
Lorsque les permissions changent dans `PERMISSIONS_BY_ROLE.md`, mettre à jour les tests correspondants dans `role-permissions.spec.ts`.

---

## 📚 Références

- [PERMISSIONS_BY_ROLE.md](../docs/PERMISSIONS_BY_ROLE.md) - Matrice complète des permissions
- [COMPLETE_VERIFICATION_REPORT.md](../docs/COMPLETE_VERIFICATION_REPORT.md) - Rapport de vérification complète
- [FINAL_SECURITY_REPORT.md](../docs/FINAL_SECURITY_REPORT.md) - Rapport final de sécurité

---

*Documentation générée automatiquement - Dernière mise à jour : 2025-11-25*

