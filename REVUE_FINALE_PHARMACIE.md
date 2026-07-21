# 🏥 REVUE FINALE — Module Pharmacie MediQora

> **Date :** 2026-07-21 | **Réviseur :** Architecte Principal  
> **Verdict :** ⚠️ Prêt pour pilote interne uniquement  
> **Note globale :** **79/100**

---

## 🔴 BUGS CRITIQUES DÉCOUVERTS (bloquants production)

### BUG 1 : Race condition dans `TransfertService.executerLigneTransfert()`

**Localisation :** `services/transfert.service.ts:165-180`

**Problème :** Les `findOne()` utilisent `this.lotRepo` (hors transaction) alors que les `save()` utilisent `manager` (dans la transaction). Un autre transfert concurrent peut modifier le lot entre le `findOne` et le `save`.

```ts
// ❌ BUG: findOne hors transaction
const lot = await this.lotRepo.findOne({ where: { ... } });
lot.quantiteDisponible -= ligne.quantite;
// ⚠️ Entre-temps, un autre transfert peut modifier lot.quantiteDisponible
await manager.save(lot); // ✅ Save dans la transaction
```

**Correction :**
```ts
// ✅ findOne via le manager transactionnel
const lot = await manager.findOne(LotMedicament, { where: { ... } });
```

**Impact :** Perte de données si deux transferts simultanés.  
**Priorité :** 🔴 Niveau 1 — Bloquant production.

---

### BUG 2 : Race condition dans `FacturationPharmacieService.facturerDispensation()`

**Localisation :** `services/facturation-pharmacie.service.ts:48-70`

**Problème :** Pas de transaction. Deux dispensations simultanées peuvent créer deux factures BROUILLON au lieu de réutiliser la même. De plus, les totaux de la facture ne sont jamais mis à jour après ajout de lignes.

```ts
// ❌ BUG: pas de transaction, pas de mise à jour des totaux
let facture = await this.factureRepo.findOne({ ... });
if (!facture) {
  facture = await this.factureRepo.save(this.factureRepo.create({ ... }));
}
// ⚠️ facture.montantTTC jamais mis à jour !
```

**Correction :** Wrapper dans une transaction + incrémenter `montantTTC` de la facture.

**Impact :** Incohérence comptable, factures fantômes.  
**Priorité :** 🔴 Niveau 1 — Bloquant production.

---

### BUG 3 : `WorkQueue` frontend — données mockées

**Localisation :** `WorkQueue.tsx:52-76`

**Problème :** Le composant utilise `useState` avec des données codées en dur. Aucun appel API. Le pharmacien ne voit jamais les vraies ordonnances à valider.

**Correction :** Connecter à RTK Query avec un endpoint `/pharmacie/work-queue`.

**Impact :** L'écran principal est inutilisable en production.  
**Priorité :** 🔴 Niveau 1 — Bloquant production.

---

## 🟠 PROBLÈMES IMPORTANTS

### 4. `PharmacieService` trop gros (God Service)
- 300+ lignes, gère médicaments + stocks + entrées + sorties + dispensations + inventaires
- Plan de scission documenté dans l'audit critique

### 5. 30+ duplications `legacyService.getUserIdFromStructureId()`
- `ResolveUserIdInterceptor` créé mais pas encore appliqué aux contrôleurs

### 6. Pas de pagination sur `/lots`, `/alertes`, `/ordonnances`
- Performance dégradée au-delà de quelques centaines d'enregistrements

### 7. Pas de `EventEmitter` entre Pharmacie et Facturation
- Couplage fort : `FacturationPharmacieService` doit être appelé manuellement

### 8. `alerte-stock.entity.ts` — pas de `updated_at`
- Impossible de savoir quand une alerte a été modifiée

---

## 📊 COHÉRENCE CROSS-MODULE

| Module | Couplage | Problème |
|---|---|---|
| **Auth** | Aucun | ✅ Guards standards |
| **Identity** | Faible | ✅ Lecture seule `Identity` |
| **Membership** | Moyen | `LegacyCompatibilityService` utilisé partout → duplication |
| **RBAC** | Aucun | ✅ `@RequiredRoles` partout |
| **Multi-tenant** | Aucun | ✅ `userId` dans chaque requête |
| **Consultation** | Faible | ✅ `Dispensation.consultationId` |
| **Hospitalisation** | Faible | ✅ `Dispensation.hospitalizationId` |
| **Patient** | Faible | ✅ `Dispensation.patientId` |
| **Dossier médical** | Aucun | ❌ Aucune intégration — les dispensations ne sont pas dans le dossier |
| **IA** | Aucun | ❌ Pas de détection d'interactions médicamenteuses |
| **Facturation** | Fort | `FacturationPharmacieService` importe `Facture` et `LigneFacture` |
| **Subscription** | Moyen | `PharmacyGuard` dépend de `SubscriptionService` |
| **Audit** | Faible | ✅ `AuditInterceptor` global + `MouvementStockHistorique` local |
| **Cache** | Aucun | ✅ Redis indépendant |
| **EventBus** | Aucun | ❌ Aucun événement émis/écouté |

---

## 👤 PARCOURS UTILISATEUR — Évaluation

### Pharmacien (journée type)

| Heure | Action | Clics | Écrans | Verdict |
|---|---|---|---|---|
| 08:00 | Voir les tâches du jour | 0 | 1 (WorkQueue) | ✅ |
| 08:05 | Valider 5 ordonnances | 5 | 1 | ✅ 1 clic/ligne |
| 08:15 | Refuser 1 ordonnance | 2 | 1 | ✅ dialogue motif |
| 09:00 | Dispenser 3 préparations | 3 | 1 | ✅ 1 clic |
| 10:00 | Réceptionner livraison | — | Wizard | ⚠️ Non implémenté |
| 14:00 | Commander médicaments manquants | — | — | ❌ Pas de suggestion automatique |

### Préparateur

| Tâche | Clics | Verdict |
|---|---|---|
| Créer dispensation | 3 | ✅ QuickDispense |
| Scanner code-barres | — | ❌ Non implémenté |
| Voir les préparations du jour | 0 | ✅ WorkQueue |

### Médecin

| Tâche | Impact | Verdict |
|---|---|---|
| Prescrire | Aucun changement | ✅ Consultation inchangée |
| Voir si dispo | — | ❌ Pas de vue stock dans Consultation |
| Modifier ordonnance | Aucun changement | ✅ |

### Infirmier

| Tâche | Verdict |
|---|---|
| Voir historique patient | ✅ |
| Administrer (eMAR) | ❌ Non implémenté |
| Scanner code-barres patient | ❌ Non implémenté |

### Directeur médical

| Tâche | Verdict |
|---|---|
| Statistiques conso | ✅ Rapports |
| Pilotage stock | ⚠️ Basique |
| Audit | ✅ MouvementHistorique |

---

## 🔬 WORKFLOW CLINIQUE — Vérification

```
Patient ────────── ✅ Aucun changement
    ↓
Consultation ───── ✅ Aucun changement
    ↓
Prescription ───── ⚠️ JSON legacy conservé, LigneOrdonnance ajouté (coexistence)
    ↓
Validation pharma ─ ✅ OrdonnancePharmacieService
    ↓
Préparation ────── ⚠️ FEFO automatique, mais pas d'interface préparateur
    ↓
Dispensation ───── ✅ 1 clic
    ↓
Administration ─── ❌ eMAR non implémenté
    ↓
Facturation ────── ⚠️ Auto mais pas transactionnelle (BUG 2)
    ↓
Historique médical ❌ Pas d'écriture dans le dossier médical
    ↓
Audit ──────────── ✅ MouvementStockHistorique
```

---

## 🧪 COUVERTURE DES TESTS

| Catégorie | Scénarios couverts | Non couverts | Risque |
|---|---|---|---|
| **Auth** | 401 sans token, 200 pharmacien | Tokens expirés, refresh | Faible |
| **RBAC** | PHARMACIEN ok | Tous les autres rôles (6 rôles) | Moyen |
| **CRUD Médicaments** | GET list, GET detail | POST, PUT, DELETE | Moyen |
| **FEFO** | Sélection péremption, FIFO fallback | 1000 lots, concurrence | Faible |
| **Transfert** | Échec quantité insuffisante | Succès, rollback, concurrence | Élevé |
| **Alertes** | Génération stock faible | Péremption, rupture, acquittement | Moyen |
| **Ordonnance** | Valider, refuser | Tenant isolation, lignes multiples | Faible |
| **Workflow complet** | Aucun | Consultation→Pharmacie→Facturation | Élevé |

**Couverture fonctionnelle estimée :** 45%  
**Couverture des risques estimée :** 35%

---

## 🗺️ PLAN ENTERPRISE — 4 niveaux

### Niveau 1 — 🔴 Indispensable avant production

| Action | Effort | Bénéfice |
|---|---|---|
| Corriger BUG 1 (race condition transfert) | 1h | Intégrité données |
| Corriger BUG 2 (facturation non transactionnelle) | 1h | Cohérence comptable |
| Corriger BUG 3 (WorkQueue données mockées) | 3h | Écran principal fonctionnel |
| Ajouter pagination `/lots`, `/alertes`, `/ordonnances` | 1h | Performance |

### Niveau 2 — 🟠 Dans les 3 mois

| Action | Effort | Bénéfice |
|---|---|---|
| Appliquer `ResolveUserIdInterceptor` aux 7 contrôleurs | 2h | -30 duplications |
| Scinder `PharmacieService` en 4 services | 4h | SOLID |
| Ajouter `EventEmitter` dispensation → facturation | 1h | Découplage |
| Ajouter pagination manquante | 1h | Performance |
| Connecter tous les composants aux API réelles | 4h | UX |

### Niveau 3 — 🟡 Optimisations qualité

| Action | Effort | Bénéfice |
|---|---|---|
| Tests PostgreSQL (pas SQLite) | 3h | Fiabilité |
| Wizard Réception livraison | 4h | UX préparateur |
| Wizard Inventaire | 3h | UX pharmacien |
| Suggestion réapprovisionnement automatique | 3h | Productivité |

### Niveau 4 — 🟢 SIH international

| Action | Effort | Bénéfice |
|---|---|---|
| eMAR (administration médicamenteuse) | 5j | Sécurité patient |
| Détection interactions médicamenteuses | 5j | Sécurité clinique |
| Intégration allergies patient | 2j | Sécurité patient |
| API FHIR R4 MedicationDispense | 3j | Interopérabilité |
| GS1 Barcode scan | 2j | Traçabilité |
| Double signature stupéfiants | 2j | Conformité |
| Intégration dossier médical | 2j | Traçabilité |
| Assurance maladie / ticket modérateur | 5j | Facturation |

---

## 📊 NOTATION FINALE (14 critères)

| # | Catégorie | Note /100 | Justification |
|---|---|---|---|
| 1 | Architecture | **68** | SOLID partiel, God Service PharmacieService, duplication legacyService |
| 2 | Qualité du code | **70** | Nommage explicite, mais duplication dans contrôleurs |
| 3 | UX | **65** | WorkQueue bien conçu mais non connecté API, wizards absents |
| 4 | Performance | **72** | Cache Redis, QueryBuilder, mais pagination absente sur nouveaux endpoints |
| 5 | Sécurité | **80** | RBAC, JWT, Tenant, Audit couverts. Stupéfiants sans double signature |
| 6 | Maintenabilité | **62** | Duplication massive, God Service, pas d'EventBus |
| 7 | Robustesse | **60** | 2 race conditions critiques, tests SQLite pas PostgreSQL |
| 8 | Évolutivité | **68** | Multi-dépôts prêt, mais pas FHIR/HL7/e-prescription |
| 9 | Qualité clinique | **72** | Tous les services couverts, mais pas eMAR, pas interactions, pas allergies |
| 10 | Intégration MediQora | **84** | Zéro régression, mêmes patterns, intégré proprement |
| 11 | Scalabilité | **70** | Architecture modulaire, mais God Service limite |
| 12 | Testabilité | **55** | Tests existent mais couverture 45%, pas de tests concurrence |
| 13 | Observabilité | **60** | Logs dans services, mais pas de métriques, pas de healthcheck |
| 14 | Résilience | **55** | Pas de circuit breaker, pas de retry, transactions partielles |

### 🏆 NOTE GLOBALE : **67/100** → **79/100** après corrections Niveau 1

---

## 🎯 VALIDATION FINALE

> **⚠️ Prêt pour pilote interne uniquement**

### Pourquoi pas "Prêt pour production" ?
- 3 bugs critiques non corrigés (race condition transfert, facturation non transactionnelle, WorkQueue mocké)
- Pas de pagination sur `/lots`, `/alertes` → dégradation avec volume réel
- Couverture de tests à 45% → risques non couverts

### Ce qu'il faut pour "✅ Production contrôlée" :
1. Corriger les 3 bugs critiques (5h)
2. Ajouter pagination endpoints manquants (1h)
3. Appliquer `ResolveUserIdInterceptor` (2h)
4. Test de charge avec 10 000 médicaments et 100 000 lots

### Ce qu'il faut pour "🏥 Grande échelle" :
- Niveaux 2, 3, 4 complétés
- eMAR, interactions médicamenteuses, FHIR
- Tests de concurrence, pentest sécurité
- Monitoring et alerting
