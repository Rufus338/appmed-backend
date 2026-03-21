# Plan d’abonnement mensuel (officiel)

Ce plan applique le principe suivant :

- ✅ **Les modules indispensables et coûteux sont limités par plan**
- ✅ **Les autres modules restent libres pour chaque structure (user)**

---

## Tarifs mensuels

| Plan       | Prix / mois |
| ---------- | ----------: |
| Free       |         0 $ |
| Start      |        30 $ |
| Pro        |        50 $ |
| Entreprise |       100 $ |

---

## Quotas mensuels (modules critiques)

> Les quotas ci-dessous s’appliquent **par structure (user)** et **par mois**.

| Ressource / module critique                        | Free | Start | Pro | Entreprise |
| -------------------------------------------------- | ---: | ----: | --: | ---------: |
| Nouveaux patients / mois                           |   30 |   100 | 300 |   Illimité |
| Nouvelles consultations / mois                     |   60 |   200 | 600 |   Illimité |
| IA consultation (générations / mois)               |   10 |   100 | 300 |   Illimité |
| Suivi d’hospitalisation (nouvelles entrées / mois) |   30 |   100 | 300 |   Illimité |
| IA suivi d’hospitalisation (générations / mois)    |    5 |    50 | 150 |   Illimité |

---

## Modules restant libres pour toutes les structures

Les modules suivants restent accessibles quel que soit le plan (sauf règles de sécurité/permissions métier existantes) :

- Lecture/consultation des données déjà créées
- Navigation des dossiers patients
- Tableau de bord standard
- Paramètres structure de base
- Impression/export standard (non massif)
- Authentification et gestion de session

> Objectif: favoriser l’adoption sans bloquer l’activité essentielle des structures.

---

## Règles de gouvernance recommandées

- **Alerte à 80%** d’usage sur chaque quota critique
- **Blocage de création** uniquement quand quota mensuel atteint
- **Aucun blocage en lecture** (les données existantes restent visibles)
- **Journalisation audit** des refus pour suivi Owner Control

---

## Notes d’implémentation backend

### 1) Alignement prix

- Free: `0`
- Start: `3000` cents
- Pro: `5000` cents
- Entreprise: `10000` cents

### 2) Champs actuellement déjà supportés

- `maxPatients`
- `maxMonthlyConsultations`
- `maxActiveHospitalizations` (à utiliser pour suivi hospit. actif)

### 3) Évolution nécessaire pour quota IA

Pour appliquer exactement le plan, ajouter des quotas dédiés (exemples) :

- `maxMonthlyIAConsultations`
- `maxMonthlyIAHospitalizationFollowups`

Sans ces deux champs, l’IA peut être activée/désactivée, mais pas limitée précisément au volume mensuel.

---

## Décision produit retenue

✅ **Oui, les autres modules restent libres pour chaque structure**.

Le payant porte uniquement sur les ressources qui impactent directement:

- la charge opérationnelle,
- les coûts IA,
- la scalabilité plateforme.
