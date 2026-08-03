# ANALYSE — Refonte du module Hospitalisation (v6.0)

> Document d'analyse **avant implémentation** — conforme à la demande.
> Périmètre : PHASE 1 (formulaire hospi), PHASE 2 (suivi SOAP + contexte clinique), PHASE 3 (facturation).
> Principes non négociables : tenant isolation, RBAC, idempotence facturation, aucune régression des workflows consultation/pharmacie/examens/soins.

---

## 0. État actuel constaté (fondé sur le code réel)

### Backend — `src/hospitalization/`
- **`hospitalization.entity.ts`** : 7 statuts (`ADMITTED`, `IN_TREATMENT`, `STABLE`, `CRITICAL`, `PENDING_DISCHARGE`, `DISCHARGED`, `TRANSFERRED`), champs `room` (texte), `bed` (texte), pas de type de chambre structuré.
- **`hospitalization-followup.entity.ts`** : 1 seul bloc `notes` + constantes vitales à plat + `medicationAdministered/careProvided/patientState` + `analyseIA` (simple-json). **Pas de structure SOAP.**
- **`hospitalization.service.ts`** :
  - `create()` émet `hospitalisation.facturable` → facture d'admission.
  - `dischargePatient()` émet `hospitalisation.jour.facturable` (1 événement/jour) + `hospitalisation.sortie`.
  - `update()` n'émet **aucun** événement de facturation (ni recalcul de journées).
  - Pas de **mise à jour automatique du statut** (`ADMITTED → IN_TREATMENT`) à la création du 1er suivi.
- **`followup.service.ts`** : `create()` émet `hospitalisation.suivi.facturable` mais ne change pas le statut de l'hospi.

### Facturation — `src/facturation/`
- `genererFactureDepuisHospitalisation()` : statut **`VALIDEE`** (incohérent : consultation/pharmacie/soins = **`BROUILLON`**), idempotence partielle (`hospitalizationId` + `isAdmission`), **tarif résolu par `type` seul** (`HOSPITALISATION_ADMISSION` / `HOSPITALISATION`) — pas par type de chambre.
- `genererFactureJourHospitalisation()` : statut **`VALIDEE`**, `typeChambre` déduit du **texte** `room` (`includes('VIP')` → VIP sinon SIMPLE). Pas de VVIP. **Idempotence absente par jour** → risque de doublons si réémission.
- `genererFactureDepuisSuiviHospitalisation()` : statut **`VALIDEE`**, **aucune idempotence** (pas de colonne `followupId` sur `facture`) → **un doublon par POST** si l'événement est rejoué.
- `facture.entity.ts` : a `consultationId`, `hospitalizationId`, `acteInfirmierId`, `acteChirurgicalId`, `dispensationId`. **Pas de `followupId`.**
- `tarif.entity.ts` : `TypeTarif` a `HOSPITALISATION_ADMISSION`, `HOSPITALISATION`, `HOSPITALISATION_JOUR`, `CHAMBRE_SIMPLE`, `CHAMBRE_VIP` — **pas de `CHAMBRE_VVIP`**, et `code` est le champ libre pour la résolution par chambre.

### Frontend — `src/features/hospitalization/`
- `HospitalizationCreateForm.tsx` : formulaire avec `room`/`bed` en texte libre, liste de 7 statuts éditables, section "Logistique et notes", champ médecin responsable **affiché via `connectedDoctorDisplay`** (déjà le nom complet — mais `medecins` filtre par `role`/`isActive` et peut afficher un fallback avec le matricule si introuvable).
- `HospitalizationDetailsPage.tsx` : suivi sous forme d'un seul bloc (notes + vitaux + médocs + soins + IA). Pas de SOAP. Section "Contexte" limitée à la consultation d'origine.
- `types.ts` : `FollowupForm`/`Followup`/`AnalyseIA` alignés sur l'ancien modèle.

### Contexte clinique — `src/clinical-context/` (déjà présent)
- `GET /patients/:id/clinical-context` existe (agrégation facts + observations + fallback legacy) via `PatientClinicalContextService`.
- **Absence** d'un endpoint dédié "contexte d'une hospitalisation / d'un suivi" (résumé consultation liée + diagnostics + antécédents + derniers examens/ordonnances/résultats/évolution).

### Signes vitaux mutualisés
- Frontend : `SignesVitauxForm` + `SignesVitauxJSON` (dans `consultations/components/SignesVitauxForm.tsx`) — réutilisable tel quel.
- Backend : `SignesVitauxDto` (dans `consultation/dto/signes-vitaux.dto.ts`) — réutilisable.
- Examen physique : la **consultation** a déjà `etatGeneral`, `teteEtCou`, `thorax`, `abdomen`, `membreSuperieur`, `membreInferieur`, `autresParticularites` + `examenNeurologiqueComplet`. Le suivi hospi n'a **rien** de tout ça.

---

## 1. Modifications de la base de données

### 1.1 Table `hospitalization` (modification)
| Colonne | Action | Type cible | Notes |
|---|---|---|---|
| `room` | **Conservée** (numéro de chambre) | varchar | Ex: `101`, `205`, `A12` |
| `bed` | **Conservée** (numéro de lit) | varchar | Ex: `1`, `2`, `3` (numéro seul) |
| `roomType` | **NOUVELLE** | enum `STANDARD \| VIP \| VVIP` | Base de la facturation |
| `status` | **Valeurs réduites** | enum 5 valeurs | voir 1.4 |
| `transferDetails` | **NOUVELLE** (nullable) | text/json | motif + destination (statut Transféré) |
| `pendingDischargeDate` | **NOUVELLE** (nullable) | timestamp | fixée quand passage "En attente de sortie" |
| `dischargeDate`, `dischargeType`, `dischargeSummary` | **Conservées** | — | inchangé |
| `medicalNotes`, `treatmentPlan` | **Conservées** (fallback) | text | deviennent read-only dans le suivi SOAP |

**Colonnes supprimées :** aucune suppression physique (éviter toute régression). `STABLE`/`CRITICAL` sont retirés **logiquement** (enum réduit + mapping de migration).

### 1.2 Table `hospitalization_followup` (refonte SOAP)
Remplacement de la structure plate par un **`soap` JSON structuré** + conservation de champs de compatibilité :

| Champ | Action | Type | Contenu |
|---|---|---|---|
| `soap` | **NOUVELLE** | jsonb/simple-json | `{ subjectif: {...}, objectif: {...}, appreciation: {...}, programme: {...} }` |
| `notes` | Conservée (nullable) | text | fallback/legacy |
| constantes vitales à plat | Conservées (nullable) | — | fallback legacy, migrées vers `soap.objectif.signesVitaux` |
| `medicationAdministered`/`careProvided`/`patientState` | Conservées (nullable) | — | legacy, non affichées dans le nouveau formulaire |
| `analyseIA` | Conservée (simple-json) | — | enrichie par le nouveau moteur IA |

Structure `soap` cible :
```jsonc
{
  "subjectif": {
    "resumeCas": "string",
    "motifActuel": "string",
    "plaintePrincipale": "string",
    "symptomesRapportes": "string"
  },
  "objectif": {
    "etatGeneral": "string",
    "signesVitaux": { /* SignesVitauxJSON */ },
    "examenPhysique": {
      "teteEtCou": "string",
      "thorax": "string",
      "abdomen": "string",
      "membresSuperieurs": "string",
      "membresInferieurs": "string",
      "neurologique": "string",
      "particularites": "string"
    }
  },
  "appreciation": {
    "evolution": "FAVORABLE | STATIONNAIRE | DEFAVORABLE",
    "diagnostics": [{ "libelle": "string", "type": "PRINCIPAL|ASSOCIE|COMPLICATION" }],
    "commentaireClinique": "string"
  },
  "programme": {
    "actions": [{
      "type": "EXAMEN_BIOLOGIQUE | IMAGERIE | ORDONNANCE | ACTE_INFIRMIER | INTERVENTION | SORTIE_PREVUE | TRANSFERT | AUTRE",
      "libelle": "string",
      "datePrevue": "date|null",
      "statut": "PLANIFIE | EN_COURS | REALISE | ANNULE"
    }]
  }
}
```

### 1.3 Table `facture` (modification — idempotence des suivis)
| Colonne | Action | Type | Notes |
|---|---|---|---|
| `followupId` | **NOUVELLE** | int, nullable, FK `hospitalization_followup.id` | idempotence suivi → facture |
| `billingAnchor` | **NOUVELLE** (nullable) | varchar | `ADMISSION \| JOUR_<n> \| SORTIE` → idempotence robuste journées/admission |

### 1.4 Enum statut (5 valeurs)
```
ADMITTED          → "Admission"
IN_TREATMENT      → "En traitement"
PENDING_DISCHARGE → "En attente de sortie"
TRANSFERRED       → "Transféré"
DISCHARGED        → "Sorti"
```
- Migration : `STABLE → IN_TREATMENT`, `CRITICAL → IN_TREATMENT` (mapping non destructif).

### 1.5 Table `tarif` (modification)
| Colonne | Action |
|---|---|
| `CHAMBRE_VVIP` | **NOUVEAU** dans l'enum `TypeTarif` |
| `code` | sert de clé de résolution par type de chambre : `CHAMBRE_STANDARD`, `CHAMBRE_VIP`, `CHAMBRE_VVIP` (et `ADMISSION_STANDARD`/`ADMISSION_VIP`/`ADMISSION_VVIP` si tarifs d'admission distincts) |

---

## 2. Nouvelles colonnes (récapitulatif)

| Table | Colonnes ajoutées |
|---|---|
| `hospitalization` | `roomType`, `transferDetails`, `pendingDischargeDate` |
| `hospitalization_followup` | `soap` (jsonb) |
| `facture` | `followupId`, `billingAnchor` |
| `tarif` | (enum) `CHAMBRE_VVIP` + codes chambre |

---

## 3. Colonnes supprimées / renommées

- **Aucune suppression physique.** Politique : conserver les colonnes legacy en fallback, les marquer obsolètes dans le code, et les migrer dans la nouvelle structure.
- Renommages **logiques uniquement** : `room` → "Numéro de chambre" (pas de renommage physique pour ne pas casser l'API/le frontend).

---

## 4. Nouvelles relations entre entités

| Relation | Type | Raison |
|---|---|---|
| `Facture.followupId → HospitalizationFollowUp.id` | ManyToOne nullable | idempotence facturation suivi |
| `Hospitalization.roomType` (enum) | valeur | base tarifaire chambre |
| `HospitalizationFollowUp.soap.programme.actions` | JSON (pas de table) | actions programmées (examens/ordonnances/actes) — créées via les modules existants, pas de nouvelle entité |

**Aucune nouvelle table** nécessaire : le contexte clinique réutilise `clinical-context` existant ; les examens/ordonnances du programme réutilisent les modules existants (`/examens`, `/ordonnances`).

---

## 5. Impacts Backend

### `hospitalization.entity.ts`
- Réduire l'enum `HospitalizationStatus` à 5 valeurs.
- Ajouter `roomType` (enum), `transferDetails` (nullable), `pendingDischargeDate` (nullable).

### `hospitalization.service.ts`
1. **`create()`** : forcer `status = ADMITTED` (ignorer toute valeur fournie) ; transmettre `roomType` dans l'événement.
2. **`create()`** : enrichir l'événement `hospitalisation.facturable` avec `roomType` (et `codeChambre`).
3. **Nouveau mécanisme de statut** :
   - `ADMITTED → IN_TREATMENT` automatique à la création du 1er suivi (dans `followup.service.create()`).
   - `PENDING_DISCHARGE` / `TRANSFERRED` / `DISCHARGED` = actions manuelles (endpoints dédiés).
   - **Retirer la possibilité de modifier `status` manuellement** via `update()` (sauf endpoints d'action) — le médecin ne change plus le statut à la main, sauf les 3 actions manuelles.
4. **`dischargePatient()`** : refonte de la facturation des journées (voir §7).

### `followup.service.ts`
1. **`create()`** : mapper le DTO SOAP → `soap` JSON ; si aucun suivi antérieur → basculer `ADMITTED → IN_TREATMENT`.
2. Émettre `hospitalisation.suivi.facturable` enrichi (déjà fait) + garantir l'idempotence.
3. **`update()`** : re-mapper SOAP.

### `followup-ia.service.ts`
- Étendre l'analyse IA pour consommer : constantes + symptômes + examen physique + diagnostics existants (l'infra OpenAI est déjà en place).

### Nouveau : endpoint "Contexte clinique d'hospitalisation"
- `GET /hospitalizations/:id/clinical-context` (ou réutiliser le pattern `PatientClinicalContextService` avec une projection ciblée) renvoyant :
  - résumé de la consultation liée (`originConsultation`),
  - diagnostics actuels,
  - antécédents utiles (faits cliniques actifs),
  - derniers examens (avec résultats),
  - dernières prescriptions,
  - dernière évolution (suivis précédents).

---

## 6. Impacts Frontend

### `HospitalizationCreateForm.tsx` (PHASE 1)
- **Supprimer** le champ Statut éditable (plus de sélecteur) — le statut est auto.
- **Ajouter** `Type de chambre` (Standard / VIP / VVIP) → `roomType`.
- **Conserver** `room` (numéro de chambre) et `bed` (numéro de lit).
- **Médecin responsable** : corriger l'affichage pour toujours montrer le **nom complet** (`identity.fullName || prenom + nom`) et ne **jamais** retomber sur le matricule. Si non résolu → message clair.
- Retirer `dischargeType`/`dischargeDate`/`dischargeSummary` du formulaire de création (réservés aux actions de sortie).

### `HospitalizationDetailsPage.tsx` (PHASE 2)
- Refonte du formulaire de suivi en **SOAP** : onglets/accords S / O / A / P.
- **O — Objectif** : réutiliser `SignesVitauxForm` (importé depuis consultation — pas de doublon) + `ExamenPhysiqueForm` (nouveau composant partagé, cf. §règles DRY) + `etatGeneral`.
- **IA clinique** : affichée entre O et A (appel à `generate-ia-analysis` existant).
- **P — Programme** : création directe d'examens (`createExamenForFollowUp`) et d'ordonnances (`createOrdonnanceForFollowUp`) — endpoints déjà présents.
- **Contexte clinique** : panneau latéral utilisant le nouvel endpoint §5.

### `types.ts`
- Refonte de `FollowupForm`/`Followup` avec la structure `soap` ; conserver la rétro-compatibilité en lecture de l'ancien modèle.

---

## 7. Impacts Facturation (PHASE 3) — architecture proposée

### Principe directeur
**Cohérence stricte avec les modules qui fonctionnent** : consultation, pharmacie, soins infirmiers génèrent une facture **BROUILLON** avec **idempotence stricte** par source. On aligne l'hospitalisation sur ce pattern.

### 7.1 Admission
- Événement `hospitalisation.facturable` enrichi (`roomType`, `codeChambre`).
- `genererFactureDepuisHospitalisation()` :
  - statut **`BROUILLON`** (alignement),
  - tarif résolu par **`code`** (catalogue) : `ADMISSION_STANDARD` | `ADMISSION_VIP` | `ADMISSION_VVIP`, fallback `type = HOSPITALISATION_ADMISSION`,
  - idempotence : `billingAnchor = 'ADMISSION'` + `hospitalizationId` (via nouvelle colonne).

### 7.2 Suivis
- Événement `hospitalisation.suivi.facturable` (existant).
- `genererFactureDepuisSuiviHospitalisation()` :
  - statut **`BROUILLON`**,
  - tarif par `code = typeSuivi`, fallback `type = SUIVI_HOSPITALISATION` (existant),
  - **idempotence nouvelle** : colonne `facture.followupId` → une seule facture par suivi.

### 7.3 Journées — mécanisme robuste (proposition détaillée)

**Objectifs :** pas de doublons ; gérer modification de dates ; réouverture ; recalcul.

**Design retenu : "recalcul idempotent au moment de la sortie", avec verrou de calcul.**

1. **Au moment de la sortie** (`dischargePatient()`) :
   - Calcul `nombreJours = ceil((dischargeDate - admissionDate) / jour)`, min 1.
   - Pour chaque jour `n ∈ [1..nombreJours]` : le service vérifie si une **facture/ligne** avec `billingAnchor = 'JOUR_<n>'` existe déjà pour cette `hospitalizationId`.
     - Si absente → création d'une ligne.
     - Si présente → **mise à jour de la ligne** (prix/quantité) au lieu d'un doublon.
   - Une seule **facture "héberge"** les lignes journalières (type `HOSPITALISATION`, statut `BROUILLON`), regroupées par chambre.
2. **Idempotence** : l'ancre `billingAnchor = 'JOUR_<n>'` + `hospitalizationId` rend le recalcul **répétable** (pas de doublon si l'événement est rejoué ou si la sortie est re-soumise).
3. **Modification de dates** (admissionDate/dischargeDate modifiées via `update()`) :
   - Le service **recalcule** et **réconcilie** : jours supprimés → lignes annulées ; jours ajoutés → lignes créées. La facture reste BROUILLON donc modifiable sans casse.
4. **Réouverture** (`DISCHARGED → IN_TREATMENT`) :
   - Action dédiée : `dischargeDate` remise à null, statut réouvert, et **la facture de journées est marquée "à recalculer"** (les lignes restent mais seront réconciliées à la prochaine sortie). Aucune nouvelle facture créée — on réutilise la même (idempotence).
5. **Suppression du schéma "1 événement par jour"** côté `dischargePatient()` (actuellement émet en boucle → fragile) au profit d'un **appel unique de réconciliation** dans `FacturationService`.

**Tarifs journées :** `code = CHAMBRE_STANDARD | CHAMBRE_VIP | CHAMBRE_VVIP` (catalogue), fallback `type = CHAMBRE_SIMPLE/CHAMBRE_VIP` (rétro-compat) puis `HOSPITALISATION_JOUR`. **Aucun montant en dur.**

### 7.4 Sortie
- `hospitalisation.sortie` → ligne de clôture (frais supplémentaires éventuels) avec `billingAnchor = 'SORTIE'`, idempotente.

---

## 8. Impacts Permissions (RBAC)

### Backend (`role-groups.ts`)
- `HOSPITALIZATION_CREATE_ROLES` / `UPDATE_ROLES` / `DELETE_ROLES` et `FOLLOWUP_*_ROLES` : **inchangés** (aucun élargissement).
- Nouvelles **actions** (mêmes rôles que UPDATE) :
  - `PENDING_DISCHARGE` (médecin senior),
  - `TRANSFERT` (médecin senior — déjà `canTransfer`),
  - `SORTIE` (médecin senior),
  - `REOUVERTURE` (médecin senior + ADMIN).
- **Aucun changement** de la matrice existante → pas de régression.

### Frontend (`useHospitalizationPermissions.ts`)
- Conserver les hooks. Ajouter `canSetPendingDischarge`, `canTransfer`, `canDischarge`, `canReopen` (dérivés de `canUpdate` + rôle).
- Masquer le sélecteur de statut manuel.

---

## 9. Impacts Performances

- **Contexte clinique** : endpoint dédié avec **projection ciblée** (pas de jointure lourde) + cache Redis versionné (pattern existant `findOne`).
- **Facturation journées** : réconciliation **une seule fois** à la sortie (au lieu de N événements) → moins d'écritures, pas de course aux doublons.
- **Suivis SOAP** : `soap` en jsonb indexé par `hospitalizationId` (index existant `IDX_FOLLOWUP_HOSPITALIZATION_ID`).
- **Antécédents/diagnostics** : réutiliser `clinical-context` (déjà optimisé).

---

## 10. Risques de régression & mitigation

| Risque | Mitigation |
|---|---|
| Changer l'enum statut casse les clients qui lisent `STABLE`/`CRITICAL` | Mapping de migration + normalisation à la lecture (décorateur/transformer) |
| Supprimer le sélecteur de statut casse l'édition existante | Le statut reste en lecture seule ; les actions dédiées remplacent l'édition libre |
| Facturation admission passe de VALIDEE → BROUILLON | Comportement voulu (alignement) ; le caissier valide. Documenté + test |
| Doublons de facture de suivi (pas de `followupId`) | Nouvelle colonne + `checkFactureExistante` |
| Doublons de factures journées | `billingAnchor` idempotent + réconciliation unique |
| Formule SOAP casse l'ancien formulaire | Rétro-compat lecture : mapper `soap` → anciens champs si présents ; `notes` conservé |
| `SignesVitauxForm` importé depuis consultation | Déjà exporté via `consultations/components/index.ts` ; aucun doublon |
| Migration des données existantes | Script non destructif (voir §11) |
| Quota/abonnement | Inchangé (déjà géré) |

---

## 11. Stratégie de migration des données existantes

Migration **non destructive**, en 3 étapes (fichiers SQL + job TS optionnel) :

1. **`hospitalization`** :
   - `UPDATE hospitalization SET roomType = 'VIP' WHERE room ILIKE '%VIP%'` ; sinon `STANDARD` (approximation, corrigeable ensuite).
   - `UPDATE hospitalization SET status = 'IN_TREATMENT' WHERE status IN ('STABLE','CRITICAL')`.
   - `pendingDischargeDate` : déduite de `dischargeDate` si `status = PENDING_DISCHARGE`.
2. **`hospitalization_followup`** :
   - Construire `soap.objectif` depuis les constantes à plat existantes (`temperature`, `bloodPressure`, ...).
   - `soap.objectif.etatGeneral` ← `patientState` ; `soap.appreciation.commentaireClinique` ← `notes` (si vide).
   - Conserver les champs legacy (aucune suppression).
3. **`facture`** :
   - Remplir `followupId` pour les factures de suivi si identifiable ; sinon laisser null (l'idempotence s'applique aux nouvelles créations).

---

## 12. Plan d'implémentation (par étapes, réversibles)

### Étape 0 — Fondations
1. Migration SQL/TypeORM : colonnes (`roomType`, `transferDetails`, `pendingDischargeDate`, `soap`, `followupId`, `billingAnchor`), enum statut réduit, enum tarif `CHAMBRE_VVIP`.
2. Migration des données (§11).

### Étape 1 — Backend modèle + DTO
3. Refonte `hospitalization.entity.ts` (enum 5, `roomType`).
4. Refonte `hospitalization-followup.entity.ts` (`soap`).
5. Refonte DTO : `create-hospitalization.dto` (roomType, suppression statut éditables), `create-followup.dto` (structure SOAP).
6. `facture.entity.ts` (`followupId`, `billingAnchor`) ; `tarif.entity.ts` (`CHAMBRE_VVIP`).

### Étape 2 — Backend services (statut + suivi)
7. `hospitalization.service.create()` : `ADMITTED` forcé + `roomType` dans l'événement.
8. `followup.service.create()` : mapping SOAP + bascule auto `ADMITTED → IN_TREATMENT`.
9. Endpoints d'action manuelle : `PENDING_DISCHARGE`, `TRANSFERT`, `SORTIE`, `REOUVERTURE`.

### Étape 3 — Facturation (alignement + journées)
10. `genererFactureDepuisHospitalisation()` : BROUILLON + tarif par code chambre + `billingAnchor='ADMISSION'`.
11. `genererFactureDepuisSuiviHospitalisation()` : BROUILLON + idempotence `followupId`.
12. Nouveau `reconcilierJourneesHospitalisation()` : réconciliation idempotente à la sortie (remplace la boucle d'événements).
13. `dischargePatient()` → appel unique à `reconcilierJourneesHospitalisation()`.

### Étape 4 — Contexte clinique + IA
14. Endpoint `GET /hospitalizations/:id/clinical-context` (projection).
15. Extension `followup-ia.service.ts` (symptômes + examen physique + diagnostics).

### Étape 5 — Frontend
16. `HospitalizationCreateForm.tsx` : type de chambre, statut auto, nom complet médecin.
17. `HospitalizationDetailsPage.tsx` : formulaire SOAP + `SignesVitauxForm` réutilisé + `ExamenPhysiqueForm` + IA + programme (examens/ordonnances).
18. Panneau "Contexte clinique" latéral.
19. `types.ts` aligné (soap).

### Étape 6 — Tests & validation
20. Tests backend (permissions, service, facturation idempotence, migration).
21. Tests frontend (permissions existants + nouveaux composants).
22. Vérification diagnostics + build + checklist UI UX.

---

## Décisions à confirmer avant développement

1. **Tarif d'admission** : distinct par chambre (`ADMISSION_STANDARD/VIP/VVIP`) ou un seul tarif d'admission + tarifs de nuit par chambre ? *(Recommandé : admisson fixe + nuit par chambre, plus simple et extensible.)*
2. **Facture des journées** : une **ligne par jour** dans une **facture unique** (recommandé) ou une **facture par jour** ?
3. **Réouverture** : autoriser la réouverture d'une hospi `DISCHARGED` avec recalcul à la prochaine sortie (recommandé) — oui/non ?
4. **Diagnostics du suivi** : stockés dans `soap.appreciation.diagnostics` (recommandé, simple) ou dans une table `hospitalization_diagnosis` dédiée (plus rigoureux, surcharge) ?
5. **Valeur `CHAMBRE_VVIP`** : à ajouter à l'enum tarif + codes catalogue — validez le nommage.
