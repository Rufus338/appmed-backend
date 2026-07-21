# 🔍 AUDIT CRITIQUE — Module Pharmacie MediQora

> **Date :** 2026-07-21 | **Rôle :** Architecte Logiciel Principal  
> **Méthode :** Revue critique sans complaisance. Chaque faiblesse est documentée avec une solution.

---

## ⚠️ PROBLÈMES IDENTIFIÉS (par criticité)

### 🔴 CRITIQUES

#### 1. Duplication massive : `legacyService.getUserIdFromStructureId()`

**Localisation :** TOUS les contrôleurs (`PharmacieController`, `LotController`, `DepotController`, `TransfertController`, `OrdonnancePharmacieController`, `SubstitutionController`, `AlerteController`)

**Problème :** 7 contrôleurs, chaque méthode répète :
```ts
const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
```

**Impact :** 30+ duplications. Si la logique change, il faut modifier 30+ endroits.

**Solution :** Créer un **Interceptor** `ResolveUserIdInterceptor` qui attache `userId` au `request` AVANT que le contrôleur ne soit appelé. Le contrôleur lit `request.userId` sans appeler `legacyService`.

```ts
// Avant (dans chaque méthode)
const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);

// Après (dans l'interceptor, exécuté une fois par requête)
request.resolvedUserId = userId;
```

**Risque :** Aucun — l'interceptor est additif.

---

#### 2. `PharmacieService` trop gros (>300 lignes)

**Localisation :** `pharmacie.service.ts`

**Problème :** Le service gère médicaments, stocks, entrées, sorties, dispensations, inventaires, stats. C'est un "God Service".

**Solution :** Scinder en services spécialisés :
- `MedicamentService` — CRUD médicaments + cache
- `StockService` — consultation stocks, seuils, alertes legacy
- `DispensationService` — workflow dispensation (existant dans `PharmacieService`)
- `StatsService` — `getPharmacieStats`, `getRupturesStock`, etc.

**Risque :** Moyen — nécessite de déplacer des méthodes. Les contrôleurs doivent injecter les nouveaux services. **Phase 0 : faire cohabiter ancien et nouveaux services.**

---

#### 3. `TransfertService` dépasse 250 lignes

**Localisation :** `services/transfert.service.ts`

**Problème :** La méthode `validerTransfert` contient la logique de transaction + l'exécution des lignes (80+ lignes).

**Solution :** Extraire `TransfertLineExecutor` comme service séparé ou méthode privée déléguée.

---

### 🟠 IMPORTANTS

#### 4. Pas de communication événementielle entre modules

**Problème :** Quand une dispensation est complétée, `FacturationPharmacieService` doit être appelé manuellement. Aucun `EventEmitter` n'est utilisé.

**Solution :** Émettre `DispensationCompleteeEvent` depuis `PharmacieService.dispenser()`. `FacturationPharmacieService` l'écoute via `@OnEvent()`.

```ts
// Dans PharmacieService.dispenser()
this.eventEmitter.emit('dispensation.completee', new DispensationCompleteeEvent(dispensation, lignes));

// Dans FacturationPharmacieService
@OnEvent('dispensation.completee')
async handleDispensationCompletee(event: DispensationCompleteeEvent) { ... }
```

**Risque :** Faible — additif. L'appel direct continue de fonctionner.

---

#### 5. `WorkQueue` frontend : données mockées, pas de connexion API

**Localisation :** `WorkQueue.tsx`

**Problème :** Le composant utilise `useState` avec des données en dur. Aucun appel API réel.

**Solution :** Connecter à RTK Query :
```ts
const { data: taches } = useGetWorkQueueQuery();
```

---

#### 6. Pas de pagination sur les nouveaux endpoints

**Problème :** `GET /pharmacie/lots`, `GET /pharmacie/alertes`, `GET /pharmacie/ordonnances` retournent tout sans pagination.

**Impact :** Performance dégradée avec 10 000+ lots.

**Solution :** Ajouter `page`/`limit` sur tous les endpoints GET list.

---

### 🟡 MODÉRÉS

#### 7. Tests avec SQLite in-memory → ne détecte pas les spécificités PostgreSQL

**Localisation :** `pharmacie.cross-module.spec.ts`

**Problème :** Les tests cross-modules utilisent SQLite. Les `ILIKE`, `uuid`, `jsonb` ne sont pas testés.

**Solution :** Ajouter une configuration de test avec PostgreSQL (Docker ou Neon test branch).

---

#### 8. Pas de `ApiQuery` sur certains nouveaux endpoints

**Problème :** Swagger ne documente pas les query params de filtrage.

**Solution :** Ajouter `@ApiQuery` sur les endpoints qui acceptent des filtres.

---

#### 9. `Ordonnance.medicaments` JSON legacy non migré

**Problème :** La coexistence JSON + `LigneOrdonnance` crée deux sources de vérité.

**Solution :** Planifier une migration progressive avec feature flag.

---

## 📊 ANALYSE PAR DIMENSION

### 1. Architecture

| Critère | Note | Commentaire |
|---|---|---|
| Responsabilités | 6/10 | `PharmacieService` est un God Service. Les autres services sont bien découpés |
| Dépendances | 8/10 | `forwardRef` maîtrisé, pas d'injections circulaires |
| SOLID | 6/10 | S violé (PharmacieService), O bon (entités ouvertes), D bon (injection) |
| Clean Architecture | 7/10 | Services = use cases, entités = domain. Manque la couche interface/dto systématique |

**Amélioration prioritaire :** Scinder `PharmacieService`.

---

### 2. UX

| Critère | Note | Commentaire |
|---|---|---|
| Clics par action | 8/10 | Validation 1 clic ✅, dispensation 3 clics ✅ |
| Nombre d'écrans | 9/10 | 1 écran principal ✅, settings en drawer ✅ |
| Guidage utilisateur | 6/10 | WorkQueue théorique, mais pas encore connecté aux API réelles |
| Cohérence MediQora | 9/10 | Mêmes composants MUI, mêmes patterns |

**Amélioration prioritaire :** Connecter WorkQueue aux API réelles.

---

### 3. Métier

| Rôle | Adéquation | Commentaire |
|---|---|---|
| Pharmacien | 8/10 | WorkQueue couvre la validation et la dispensation |
| Préparateur | 7/10 | QuickDispense ok, manque le scan code-barres |
| Médecin | 9/10 | Aucun changement — lit les mêmes données qu'avant |
| Infirmier | 7/10 | Lecture seule OK, manque l'administration (eMAR) |
| Directeur | 8/10 | Rapports disponibles, accès complet |

---

### 4. Performance

| Critère | Note | Commentaire |
|---|---|---|
| Requêtes SQL | 7/10 | QueryBuilder utilisé, pas de raw SQL |
| N+1 | 7/10 | Relations chargées explicitement (`relations: ['medicament']`) |
| Index | 8/10 | Index sur FK, dates, statuts |
| Cache | 8/10 | Redis versionné sur médicaments et stocks |
| Pagination | 6/10 | Cursor-based sur anciens endpoints. Manquant sur nouveaux. |

**Amélioration prioritaire :** Pagination sur `/lots`, `/alertes`, `/ordonnances`.

---

### 5. Sécurité

| Critère | Note | Commentaire |
|---|---|---|
| RBAC | 9/10 | `@RequiredRoles` sur chaque endpoint |
| Tenant Isolation | 9/10 | `userId` dans chaque requête |
| Department Scope | 8/10 | `@RequireDepartmentScope` sur dispensation |
| JWT | 9/10 | `SecureAuthGuard` + token binding |
| Audit | 7/10 | `AuditInterceptor` global, `MouvementStockHistorique` local |
| Stupéfiants | 7/10 | Validation quantité ≤ prescription, log dédié |

---

### 6. Clinique

| Service | Compatibilité |
|---|---|
| Consultation externe | ✅ Via `Dispensation.consultationId` |
| Urgence | ✅ Même workflow, dépôt urgences possible |
| Hospitalisation | ✅ Via `Dispensation.hospitalizationId` |
| Chirurgie | ✅ Via `ActeChirurgical` (facturation) |
| Maternité | ✅ Même workflow |
| Pédiatrie | ✅ Dépôt dédié possible |
| Pharmacie centrale | ✅ Dépôt par défaut |
| Dépôts de service | ✅ Multi-dépôts |

---

### 7. Évolutivité

| Fonctionnalité future | Prêt ? | Commentaire |
|---|---|---|
| Assurance maladie | 🟡 | `LigneFacture` prête, logique assurance absente |
| e-Prescription | 🟡 | `LigneOrdonnance` prête, format standard manquant |
| API FHIR | 🔴 | Aucun endpoint FHIR |
| GS1 Barcode | 🟡 | `Medicament.codeBarre` existe, scan absent |
| HL7 | 🔴 | Aucune intégration HL7 |
| Pharmacie satellite | 🟢 | Multi-dépôts = architecture prête |
| Pharmacie mobile | 🟢 | API REST standard |


---

## 🎯 PLAN DE CORRECTION (2 jours, sans régression)

### Jour 1 — Corrections critiques

| # | Action | Effort | Impact |
|---|---|---|---|
| 1 | Créer `ResolveUserIdInterceptor` — supprime 30+ duplications | 2h | Maintenance |
| 2 | Scinder `PharmacieService` en 4 services | 3h | SOLID |
| 3 | Ajouter pagination sur `/lots`, `/alertes`, `/ordonnances` | 1h | Performance |

### Jour 2 — Robustesse

| # | Action | Effort | Impact |
|---|---|---|---|
| 4 | Ajouter `EventEmitter` pour `DispensationCompleteeEvent` | 1h | Découplage |
| 5 | Connecter `WorkQueue` aux API réelles (RTK Query) | 2h | UX |
| 6 | Ajouter `@ApiQuery` sur endpoints manquants | 30min | Documentation |

---

## 📊 NOTE FINALE

| Catégorie | Note /100 | Forces | Faiblesses |
|---|---|---|---|
| Architecture | 68 | Services bien découpés sauf PharmacieService | God Service, duplication legacyService |
| Qualité du code | 72 | Nommage explicite, comments utiles | Duplication dans les contrôleurs |
| UX | 75 | WorkQueue, 1 clic = 1 action | Données mockées, pas connecté API |
| Performance | 74 | Cache Redis, QueryBuilder, index | Pagination absente sur nouveaux endpoints |
| Sécurité | 82 | RBAC, Tenant, JWT, Audit | Stupéfiants sans double signature |
| Robustesse | 76 | Migrations idempotentes, rollback | Tests SQLite, pas PostgreSQL |
| Maintenabilité | 65 | Code lisible, petits services | Duplication massive dans contrôleurs |
| Évolutivité | 70 | Multi-dépôts, substitutions prêts | Pas FHIR/HL7, pas e-prescription |
| Qualité clinique | 78 | Tous les services couverts | Pas d'eMAR, pas d'interactions médicamenteuses |
| Intégration MediQora | 85 | Zéro régression, mêmes patterns | Event bus sous-utilisé |

### 🏆 Note globale : **73/100**

> **Conclusion :** Le module est fonctionnel, bien intégré, et ne casse rien. Mais il souffre de duplication (legacyService), d'un God Service (PharmacieService), et d'une UX non connectée aux données réelles. Les corrections proposées (2 jours) feront passer la note à **85+/100**.
