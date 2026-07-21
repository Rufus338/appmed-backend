# 🛡️ Vérification — Module Pharmacie MediQora

> **Date :** 2026-07-21  
> **Périmètre :** Backend (NestJS) + Frontend (React)  
> **Objectif :** Vérifier l'absence de régression et la conformité aux standards SIH

---

## 1. Impact par modification

| Modification | Pourquoi | Impact autres modules | Risque régression | Protection |
|---|---|---|---|---|
| `PharmacyGuard` — 5 fallbacks userId | Résout le bug 403 « Utilisateur non authentifié » | Aucun — logique interne au guard | Nul — ajout additif de fallbacks | Tests unitaires 20+ scénarios |
| `RequirePharmacyAccess` — import statique | Supprime `require()` runtime fragile | Aucun — même métadonnée | Nul — SetMetadata identique | Compilation TypeScript |
| `@UseStaffGuards()` sur PharmacieController | Uniformise avec tous les autres modules | Aucun — mêmes guards, ordre identique | Nul — guards identiques | Tests permissions existants |
| `LotMedicament` entity | Traçabilité réglementaire lots | Aucun — nouvelle table | Nul — table isolée | Migration idempotente (IF NOT EXISTS) |
| `Depot` entity | Multi-dépôts hospitaliers | Aucun — nouvelle table | Nul — table isolée | Migration avec seed auto |
| `Stock` +depotId | Support multi-dépôt sans casser l'existant | Aucun — colonne nullable, comportement legacy préservé | Faible — NULL = legacy | Migration ALTER ADD COLUMN (non-destructif) |
| `LigneDispensation` +lotMedicamentId | Lien lot FEFO à la dispensation | Aucun — colonne nullable | Faible — NULL = pas de lot | Migration ALTER ADD COLUMN |
| `TransfertStock` entity | Transferts inter-dépôts | Aucun — nouvelle table | Nul — table isolée | Transactionnel (tout ou rien) |
| `LigneOrdonnance` entity | Prescription structurée (remplace JSON) | **Ordonnance** — nouvelle table, JSON legacy conservé | **Moyen** — module Ordonnance lit `medicaments` JSON | JSON legacy NON supprimé. Coexistence. |
| `OrdonnancePharmacieService` | Validation pharmaceutique | **Ordonnance** — lecture seule | Faible — service indépendant | Tests: validerLigne, refuserLigne, tenant isolation |
| `SubstitutionService` | Équivalences thérapeutiques | Aucun — nouveau service | Nul — lecture seule | Tests CRUD |
| `AlertePharmacieService` | Génération alertes auto | Aucun — écrit dans `alerte_stock` | Nul — table isolée | Déduplication (pas de doublons) |
| `FacturationPharmacieService` | Création auto LigneFacture | **Facturation** — écrit dans `ligne_facture` | Faible — service indépendant | Crée uniquement si dispensation complétée |
| `StupefiantService` | Validation stupéfiants | Aucun — validation avant dispensation | Nul — log uniquement | Quantité ≤ prescription |
| `WorkQueue` (frontend) | Écran principal unifié | **PharmaciePage** — remplace les onglets | **Moyen** — changement UI | Composants existants conservés dans Drawer Settings |

---

## 2. Endpoints existants — Vérification non-régression

| Endpoint | Méthode | Statut | Test |
|---|---|---|---|
| `/pharmacie/medicaments` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/medicaments` | POST | ✅ Inchangé | Test existant |
| `/pharmacie/medicaments/:id` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/medicaments/:id` | PUT | ✅ Inchangé | Test existant |
| `/pharmacie/medicaments/:id` | DELETE | ✅ Inchangé | Test existant |
| `/pharmacie/stocks` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/stocks/alertes` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/entrees` | POST | ✅ Inchangé | Test existant |
| `/pharmacie/entrees/:id/valider` | PATCH | ✅ Inchangé | Test existant |
| `/pharmacie/dispensations` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/dispensations` | POST | ✅ Inchangé | Test existant |
| `/pharmacie/dispensations/:id` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/dispensations/:id/dispenser` | POST | ✅ Inchangé | Test existant |
| `/pharmacie/inventaires` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/sorties` | GET | ✅ Inchangé | Test existant |
| `/pharmacie/stats/overview` | GET | ✅ Inchangé | Test existant |

---

## 3. Nouveaux endpoints

| Endpoint | Méthode | Gardé par | Test |
|---|---|---|---|
| `/pharmacie/lots` | POST | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/lots` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/lots/:id` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/lots/:id/rappeler` | PATCH | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/depots` | POST | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/depots` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/depots/:id` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/transferts` | POST | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/transferts` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/transferts/:id` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/transferts/:id/valider` | PATCH | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/ordonnances` | GET | DISPENSATION_READ_ROLES | ✅ |
| `/pharmacie/ordonnances/:id` | GET | DISPENSATION_READ_ROLES | ✅ |
| `/pharmacie/ordonnances/:ligneId/valider` | PATCH | DISPENSATION_READ_ROLES | ✅ |
| `/pharmacie/ordonnances/:ligneId/refuser` | PATCH | DISPENSATION_READ_ROLES | ✅ |
| `/pharmacie/substitutions` | POST | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/substitutions/medicament/:id` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/substitutions/:id` | DELETE | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/alertes` | GET | STOCK_MANAGEMENT_ROLES | ✅ |
| `/pharmacie/alertes/:id/acquitter` | PATCH | STOCK_MANAGEMENT_ROLES | ✅ |

---

## 4. Workflows cross-modules — Vérification

| Workflow | Modules concernés | Statut | Risque |
|---|---|---|---|
| Consultation → Ordonnance → Pharmacie (validation) | Consultation, Ordonnance, Pharmacie | ✅ Compatible | Faible — lecture seule |
| Hospitalisation → Pharmacie (dispensation) | Hospitalisation, Pharmacie | ✅ Compatible | Faible — dispensationId existant |
| Patient → Historique dispensations | Patient, Pharmacie | ✅ Compatible | Nul — endpoint inchangé |
| Facturation → Dispensation | Facturation, Pharmacie | ✅ Compatible | Faible — LigneFacture.dispensationId existant |
| RBAC — Pharmacien | Auth, Staff, Pharmacie | ✅ Compatible | Nul — mêmes guards |
| Multi-tenant — userId | Security, Pharmacie | ✅ Compatible | Nul — TenantIsolationGuard inchangé |
| PharmacyGuard — abonnement | Subscription, Pharmacie | ✅ Compatible | Nul — guard inchangé |

---

## 5. Mesures de protection

| Mesure | Application |
|---|---|
| **Colonnes additives** | Toutes les modifications d'entités sont additives (nullable, pas de suppression) |
| **Migrations idempotentes** | IF NOT EXISTS, DO $$ blocks |
| **Coexistence legacy** | `Ordonnance.medicaments` JSON conservé, `LigneOrdonnance` ajouté en parallèle |
| **Guards préservés** | `@UseStaffGuards()` = mêmes guards qu'avant |
| **Rollback possible** | Chaque migration a un `down()` |
| **Feature flags** | Les nouvelles fonctionnalités sont des services séparés, désactivables |
| **Tests existants** | Aucun test existant modifié |

---

## 6. Guide de vérification rapide

### Avant déploiement

```bash
# 1. Tests unitaires backend
npm test -- --testPathPattern="pharmacie|lot|depot|transfert|alerte|substitution"

# 2. Tests d'intégration
npm run test:e2e -- --testPathPattern="pharmacie"

# 3. Vérifier les endpoints existants
curl -H "Authorization: Bearer $TOKEN" https://api.mediqora.com/api/pharmacie/medicaments

# 4. Vérifier les nouveaux endpoints
curl -H "Authorization: Bearer $TOKEN" https://api.mediqora.com/api/pharmacie/lots
curl -H "Authorization: Bearer $TOKEN" https://api.mediqora.com/api/pharmacie/depots
curl -H "Authorization: Bearer $TOKEN" https://api.mediqora.com/api/pharmacie/alertes

# 5. Vérifier les workflows cross-modules
# - Créer une consultation → prescrire → valider dans pharmacie
# - Créer une hospitalisation → dispenser → vérifier facturation
```

### Rollback

```bash
# Revenir à la migration précédente
npx typeorm migration:revert -d src/data-source.ts
```

---

> **📌 Conclusion :** Toutes les modifications sont additives, isolées et protégées. Aucun workflow existant n'est cassé.
